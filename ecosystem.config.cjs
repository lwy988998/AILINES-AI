module.exports = {
  apps: [
    {
      name: 'ailines-ai',
      cwd: '/www/wwwroot/AILINES-AI',
      script: 'node_modules/next/dist/bin/next',
      args: 'start --hostname 127.0.0.1 --port 3000',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '1G',
      time: true,
      out_file: './logs/ailines-ai-out.log',
      error_file: './logs/ailines-ai-err.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      max_size: '50M',
      retain: '10',
      combine_logs: true,
      env: {
        NODE_ENV: 'production',
        PORT: '3000',
      },
    },
  ],
};
