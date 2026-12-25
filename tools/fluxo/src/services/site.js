// Ponte com o site do Vortex: o Fluxo roda num iframe da aba "Mapas" e o site diz quem é o perfil aberto.
const pai = () => {
  try {
    return window.parent !== window && window.parent.location.origin === window.location.origin ? window.parent : null;
  } catch (e) {
    return null;
  }
};

// { code, name } do perfil aberto no site, ou null
export function perfilDoSite() {
  const p = pai();
  return p && p.vortexPerfil ? p.vortexPerfil() : null;
}

// Endereço da aba Mapas do site (o Fluxo fica na subpasta fluxo/)
export const enderecoDoSite = () => new URL('../', window.location.href.split(/[?#]/)[0]).href;
