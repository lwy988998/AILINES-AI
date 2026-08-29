import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth/currentUser';
import { getMembershipLabel, getMembershipLimits, normalizeMembershipTier, type UsageType } from '@/lib/membership/tiers';
import { getMembershipPermissions } from '@/lib/membership/permissions';
import { checkUsageLimit } from '@/lib/membership/usage';
import { withRequestLogging } from '@/lib/log-context';
import { createLogger, toLogError } from '@/lib/log';

const logger = createLogger('api');

const USAGE_TYPES: UsageType[] = ['course_generate', 'learn_generate', 'image_generate', 'assistant_chat'];

export const GET = withRequestLogging(async (request: NextRequest) => {
  try {
    const user = await getCurrentUserFromRequest(request);
    const anonymousId = request.nextUrl.searchParams.get('anonymousId')?.trim() || undefined;
    const tier = normalizeMembershipTier(user?.membershipTier);
    const usageEntries = await Promise.all(
      USAGE_TYPES.map(async (type) => {
        const usage = await checkUsageLimit({ userId: user?.id, anonymousId, tier, type });
        return [type, { used: usage.used, limit: usage.limit, remaining: usage.remaining }] as const;
      }),
    );

    return NextResponse.json({
      tier,
      label: getMembershipLabel(tier),
      status: user?.membershipStatus || 'active',
      membershipStartedAt: user?.membershipStartedAt || null,
      membershipExpiresAt: user?.membershipExpiresAt || null,
      limits: getMembershipLimits(tier),
      permissions: getMembershipPermissions({ tier, status: user?.membershipStatus, expiresAt: user?.membershipExpiresAt }),
      usage: Object.fromEntries(usageEntries),
    });
  } catch (error) {
    logger.error('membership me failed', { operation: 'getMembershipMe', error: toLogError(error) });
    return NextResponse.json({
      tier: 'free',
      label: 'Free',
      status: 'active',
      limits: getMembershipLimits('free'),
      permissions: getMembershipPermissions('free'),
      usage: {},
    });
  }
});
