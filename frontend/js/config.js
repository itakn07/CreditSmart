// js/auth.js
function getSession() {
  try {
    const raw = localStorage.getItem(CREDITSMART_CONFIG.sessionKey);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('Erreur lecture session CreditSmart :', err);
    return null;
  }
}

function saveSession(userData) {
  if (!userData || typeof userData !== 'object') return null;

  const normalizedRole = (userData.role || 'agent_client').trim();
  const sessionPayload = {
    nom: (userData.nom || 'Utilisateur').trim(),
    role: normalizedRole,
    fonction: (
      userData.fonction ||
      CREDITSMART_CONFIG.roleLabels[normalizedRole] ||
      'Utilisateur'
    ).trim(),
    email: (userData.email || '').trim(),
    token: userData.token || null,
    loggedAt: new Date().toISOString()
  };

  localStorage.setItem(
    CREDITSMART_CONFIG.sessionKey,
    JSON.stringify(sessionPayload)
  );
  return sessionPayload;
}

function clearSession() {
  localStorage.removeItem(CREDITSMART_CONFIG.sessionKey);
}

function redirectByRole(role) {
  const target =
    CREDITSMART_CONFIG.roleRoutes[role] ||
    CREDITSMART_CONFIG.roleRoutes.agent_client;
  window.location.href = target;
}

function requireRole(allowedRoles = []) {
  const session = getSession();

  if (!session || !session.role) {
    window.location.href = CREDITSMART_CONFIG.loginPage;
    return null;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    if (!allowedRoles.includes(session.role)) {
      redirectByRole(session.role);
      return null;
    }
  }

  return session;
}

function logout() {
  clearSession();
  window.location.href = CREDITSMART_CONFIG.loginPage;
}

// Helper prêt pour brancher Node.js / Python tout en gardant un fallback propre
async function apiFetch(endpoint, options = {}) {
  const session = getSession();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }

  const url = `${CREDITSMART_CONFIG.apiBaseUrl}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers
  });

  if (response.status === 401) {
    logout();
    return null;
  }

  return response;
}