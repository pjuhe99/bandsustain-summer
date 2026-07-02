module.exports = {
  apps: [
    {
      name: "summer-bandsustain",
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3102",
      interpreter: "node",
      cwd: "/var/www/html/_______site_BANDSUSTAIN_SUMMER/public_html/summer",
      env: { NODE_ENV: "production" },
    },
  ],
};
