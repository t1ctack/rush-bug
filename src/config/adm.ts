/**
 * Conta do dono do jogo. Vale o identificador, que o Google dá e ninguém escolhe: outro "t1ctack" não vira ADM.
 * Ela ganha a coroa e o modo teste. O modo teste mexe só no aparelho e nunca manda nada ao servidor,
 * por isso as regras do banco têm uma exceção só para ela: trocar de apelido sem pagar.
 */
export const UID_DO_ADM = 'fDtx29LxcMdWY9WeVF3BsqYdMZK2';
const ADM = import.meta.env.MODE === 'teste' ? 'dono' : UID_DO_ADM;
export const ehAdm = (uid: string | null | undefined): boolean => uid === ADM;
