// js/config.js
const CREDITSMART_CONFIG = Object.freeze({
  appName: 'CreditSmart',
  currency: 'FCFA',
  sessionKey: 'creditsmart_user',
  loginPage: 'login.html',
  apiBaseUrl: '', // Exemple futur : 'http://localhost:3000/api' ou '/api'
  roleRoutes: {
    agent_client: 'index_agent.html',
    analystes: 'index_analyst.html',
    chef_service: 'index_chef_service.html',
    admin: 'index_admin.html'
  },
  roleLabels: {
    agent_client: 'Agent clientèle',
    analystes: 'Analyste crédit',
    chef_service: 'Chef de service',
    admin: 'Administrateur'
  }
});