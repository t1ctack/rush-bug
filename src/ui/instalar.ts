/** Instalar o jogo como app. Cada navegador deixa de um jeito: onde não há botão, explicamos o caminho. */
interface Convite extends Event { prompt(): Promise<unknown> }
let convite: Convite | null = null;
let avisar = () => {};

const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const celular = matchMedia('(pointer: coarse)').matches;
/** Dentro do portfólio ou da prévia não dá para instalar: só na página do próprio jogo. */
const sozinho = window.top === window.self && import.meta.env.MODE !== 'unico';
export const SITE = 'rushbug-game.web.app';

window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); convite = ev as Convite; avisar(); });
window.addEventListener('appinstalled', () => { convite = null; avisar(); });

export const jaInstalado = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const aoMudarInstalacao = (fn: () => void) => { avisar = fn; };
export async function instalar(): Promise<void> { const c = convite; convite = null; await c?.prompt(); avisar(); }

/** O que mostrar para a pessoa neste aparelho. Vazio quando o jogo já está instalado. */
export function blocoDeInstalar(): string {
  if (jaInstalado()) return '';
  const passos = !sozinho ? `Abra <b>${SITE}</b> no navegador do celular e instale por lá.`
    : convite ? 'Ele ganha ícone na tela inicial, abre em tela cheia e funciona sem internet.'
    : ios ? 'No Safari, toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>. Entre na sua conta dentro do app para levar o progresso.'
    : celular ? 'No menu do navegador, toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.'
    : `No celular, abra <b>${SITE}</b> e instale como app.`;
  return `<div class="instalar"><img src="./icones/nome-192.png" width="64" height="64" alt=""><div><h3>${convite || celular ? 'Instale o Rush Bug' : 'Leve para o celular'}</h3><p>${passos}</p></div>${sozinho && convite ? '<button type="button" class="segundo" data-instalar>Instalar</button>' : ''}</div>`;
}

let saiuVersaoNova = false;
let livre = () => false;
/** Troca para a versão nova só quando não atrapalha. */
function trocarVersao(): void { if (saiuVersaoNova && livre()) { saiuVersaoNova = false; location.reload(); } }

/** Saiu versão nova? O navegador baixa em segundo plano e avisa quando ela estiver pronta. */
export function conferirVersao(): void {
  if (import.meta.env.MODE !== 'production' || !('serviceWorker' in navigator)) return;
  trocarVersao();
  void navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
}

/** Guarda o jogo no aparelho, para abrir rápido e sem internet, e mantém ele atualizado. `podeRecarregar` diz se a pessoa está parada no menu. */
export function guardarNoAparelho(podeRecarregar: () => boolean): void {
  if (import.meta.env.MODE !== 'production' || !('serviceWorker' in navigator)) return;
  livre = podeRecarregar;
  const meu = import.meta.url.split('/').pop()!;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // A página aberta pode já ser a nova. Só recarrega se o site estiver usando outro arquivo. O número no fim escapa de qualquer cópia guardada.
    void fetch(`./?agora=${Date.now()}`, { cache: 'no-store' }).then((r) => r.text()).then((pagina) => { if (/assets\/index-/.test(pagina) && !pagina.includes(meu)) { saiuVersaoNova = true; trocarVersao(); } }).catch(() => {});
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferirVersao(); });
  void navigator.serviceWorker.register('./sw.js').catch(() => {});
}
