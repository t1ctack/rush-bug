/**
 * Conta do dono do jogo. Vale o identificador, que o Google dá e ninguém escolhe: outro "t1ctack" não vira ADM.
 * Ela ganha a coroa e o modo teste. O modo teste mexe só no aparelho e nunca manda nada ao servidor,
 * por isso não existe nenhuma exceção para ela nas regras do banco.
 */
const ADM = import.meta.env.MODE === 'teste' ? 'dono' : 'fDtx29LxcMdWY9WeVF3BsqYdMZK2';
export const ehAdm = (uid: string | null | undefined): boolean => uid === ADM;
