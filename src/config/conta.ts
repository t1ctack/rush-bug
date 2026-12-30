import type { ConfigFirebase } from '../nuvem/firebase';

/**
 * Endereço do projeto no Firebase. Vazio = sem contas, e o jogo segue só no aparelho.
 *
 * Isto não é senha: a chave web do Firebase é pública por natureza e vai no código de qualquer site que o usa.
 * Quem protege os dados são as regras em firebase/firestore.rules e a lista de domínios autorizados.
 */
export const FIREBASE: ConfigFirebase | null = null;
