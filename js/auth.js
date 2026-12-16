// Gestion des comptes fictifs (RGPD-safe) et de la session dans localStorage
const DEFAULT_USERS = [
  { id: 1, nom: 'Agent Plaine Commune', email: 'client@demo.fr', pass: 'client123', role: 'CLIENT', actif: true },
  { id: 2, nom: 'Responsable Terrain', email: 'gestionnaire@demo.fr', pass: 'gestion123', role: 'GESTIONNAIRE', actif: true },
  { id: 3, nom: 'Administrateur SIG', email: 'admin@demo.fr', pass: 'admin123', role: 'ADMIN', actif: true }
];

function getUsers() {
  const raw = localStorage.getItem('ec_users');
  if (!raw) {
    localStorage.setItem('ec_users', JSON.stringify(DEFAULT_USERS));
    return [...DEFAULT_USERS];
  }
  return JSON.parse(raw);
}

function saveUsers(users) {
  localStorage.setItem('ec_users', JSON.stringify(users));
}

function getSession() {
  const raw = sessionStorage.getItem('ec_session');
  return raw ? JSON.parse(raw) : null;
}

function loginUser(email, pass) {
  const u = getUsers().find(x => x.email.toLowerCase() === email.trim().toLowerCase() && x.pass === pass);
  if (!u) return { ok: false, msg: 'Identifiant ou mot de passe incorrect.' };
  if (!u.actif) return { ok: false, msg: 'Ce compte est désactivé.' };
  sessionStorage.setItem('ec_session', JSON.stringify(u));
  return { ok: true, user: u };
}

function logoutUser() {
  sessionStorage.removeItem('ec_session');
  window.location.href = 'index.html';
}

// Vérifie les droits d'accès à la page et affiche la barre de navigation du rôle
function requireRole(allowedRoles) {
  const user = getSession();
  if (!user) {
    window.location.href = 'index.html';
    return null;
  }
  if (!allowedRoles.includes(user.role)) {
    alert('Accès refusé : votre profil (' + user.role + ') ne dispose pas des droits pour cette page.');
    window.location.href = user.role === 'CLIENT' ? 'carte-client.html' : 'carte-gestion.html';
    return null;
  }

  const nav = document.getElementById('role-nav');
  if (nav) {
    const page = window.location.pathname.split('/').pop();
    let links = '';
    if (user.role === 'CLIENT') {
      links += `<a href="carte-client.html" class="${page === 'carte-client.html' ? 'active' : ''}">🗺️ Carte Consultation</a>`;
    } else {
      links += `<a href="carte-gestion.html" class="${page === 'carte-gestion.html' ? 'active' : ''}">✏️ Carte Éditable</a>`;
    }
    if (user.role === 'ADMIN') {
      links += `<a href="admin-comptes.html" class="${page === 'admin-comptes.html' ? 'active' : ''}">👥 Gestion des Comptes</a>`;
      links += `<a href="admin-import.html" class="${page === 'admin-import.html' ? 'active' : ''}">📥 Import Données CSV</a>`;
    }
    nav.innerHTML = `
      <div class="nav-links">
        <strong>💡 Plaine Commune · SIG</strong>
        ${links}
      </div>
      <div style="display:flex;align-items:center;gap:10px">
        <span>${user.nom}</span>
        <span class="role-badge role-${user.role}">${user.role}</span>
        <button class="sec" style="padding:3px 8px;font-size:11px" onclick="logoutUser()">Déconnexion</button>
      </div>
    `;
  }
  return user;
}