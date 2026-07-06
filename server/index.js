const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 5336;
const app = createApp();

app.listen(PORT, () => {
  console.log(`Dealstack running`);
  console.log(`  App : http://localhost:${PORT}/admin`);
  console.log(`  API : http://localhost:${PORT}/api/health`);
});
