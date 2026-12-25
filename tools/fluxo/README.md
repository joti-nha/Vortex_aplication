# Fluxo (aba Mapas do site)

Código do Fluxo adaptado do repositório `joti-nha/vortex-moba` para rodar dentro do site do Vortex.
A pasta `fluxo/`, na raiz, é gerada a partir daqui. Não edite lá.

Diferenças do aplicativo original:

- sem telas de conta: usa o perfil aberto no site (`src/services/site.js` e `src/services/auth.js`);
- os links de mesa apontam para `#/mapas/CODIGO`;
- a tela inicial mostra os mapas do perfil primeiro;
- cores do site.

Os dados ficam no Firestore do Fluxo (`vortex-mobile-21f79`), o mesmo do aplicativo.

Para compilar depois de mudar algo:

    cd tools/fluxo
    npm ci
    npm run build
