import { ARMAS, NIVEL_MAXIMO } from '../src/config/armas';
import { CARTAS, NIVEL_MAXIMO_CARTA } from '../src/config/cartas';
import { CUSTOS, LIMITES, PADRAO_DO_APELIDO } from '../src/config/limites';
import { UID_DO_ADM } from '../src/config/adm';
import { ITENS, NIVEL_MAXIMO_ITEM } from '../src/config/itens';
import { CORACOES, MOTOS, PRECO_DO_APELIDO } from '../src/config/loja';
import { NIVEL_MAXIMO_MOTO } from '../src/config/moto';
import { PERSONAGENS } from '../src/config/personagens';

const lista = (l: readonly string[]) => `[${l.map((x) => `'${x}'`).join(', ')}]`;
const ids = (l: readonly { id: string }[]) => lista(l.map((x) => x.id));
const tabela = (o: Record<string, number[]>) => `{${Object.entries(o).map(([k, v]) => `'${k}': [${v.join(', ')}]`).join(', ')}}`;
const c = LIMITES.corrida;

/** Regras do banco, escritas a partir da configuração do jogo. `npm run regras` atualiza o arquivo. */
export const regras = () => `// Gerado por firebase/regras.ts. Não edite aqui: mude a configuração e rode "npm run regras".
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function eu(uid) { return request.auth != null && request.auth.uid == uid; }
    function novo() { return request.resource.data; }
    function antes() { return resource.data; }
    function inteiro(v, ate) { return v is int && v >= 0 && v <= ate; }
    function nivel(v, de, ate) { return v is int && v >= de && v <= ate; }
    function doc(caminho) { return getAfter(/databases/$(db)/documents/$(caminho[0])/$(caminho[1])).data; }

    // ---------- Progresso: moedas e compras ----------

    function progressoValido(p) {
      return p.versao == 1 && p.keys().hasOnly(['versao', 'moedas', 'coracoes', 'personagem', 'personagens', 'arma', 'armas', 'cartas', 'motos', 'moto', 'itens', 'recorde'])
        && inteiro(p.moedas, 9999999) && inteiro(p.coracoes, 9999999) && inteiro(p.motos, 9999999) && nivel(p.moto, 1, ${NIVEL_MAXIMO_MOTO})
        && p.personagens.keys().hasOnly(${ids(PERSONAGENS)}) && p.personagem in ${ids(PERSONAGENS)} && p.personagens[p.personagem] == true
        && p.armas.keys().hasOnly(${ids(ARMAS)}) && p.arma in ${ids(ARMAS)} && p.armas[p.arma] > 0
        && ${ARMAS.map((a) => `nivel(p.armas['${a.id}'], ${a.preco === 0 ? 1 : 0}, ${NIVEL_MAXIMO})`).join(' && ')}
        && p.cartas.keys().hasOnly(${ids(CARTAS)})
        && ${CARTAS.map((x) => `nivel(p.cartas['${x.id}'], 1, ${NIVEL_MAXIMO_CARTA})`).join(' && ')}
        // Contas de antes dos itens não têm este campo: valem nível 1.
        && p.get('itens', {}).keys().hasOnly(${ids(ITENS)}) && ${ITENS.map((i) => `nivel(item(p, '${i.id}'), 1, ${NIVEL_MAXIMO_ITEM})`).join(' && ')}
        && p.recorde.keys().hasOnly(['distancia', 'mortes', 'bosses']) && inteiro(p.recorde.distancia, 99999999) && inteiro(p.recorde.mortes, 99999999) && inteiro(p.recorde.bosses, 99999999);
    }
    function item(p, id) { return p.get('itens', {}).get(id, 1); }
    // Quanto vale tudo que a pessoa tem.
    function itens(p) { let t = ${tabela(CUSTOS.itens)}; return ${ITENS.map((i) => `t['${i.id}'][item(p, '${i.id}')]`).join(' + ')}; }
    function gente(p) { return ${PERSONAGENS.map((x) => `(p.personagens['${x.id}'] == true ? ${CUSTOS.personagens[x.id]} : 0)`).join(' + ')}; }
    function armas(p) { let t = ${tabela(CUSTOS.armas)}; return ${ARMAS.map((a) => `t['${a.id}'][p.armas['${a.id}']]`).join(' + ')}; }
    function cartas(p) { let t = [${CUSTOS.carta.join(', ')}]; return ${CARTAS.map((x) => `t[p.cartas['${x.id}']]`).join(' + ')}; }
    function estoque(p) { return (p.coracoes > ${CORACOES.iniciais} ? (p.coracoes - ${CORACOES.iniciais}) * ${CUSTOS.coracao} : 0) + (p.motos > ${MOTOS.iniciais} ? (p.motos - ${MOTOS.iniciais}) * ${CUSTOS.motoEmEstoque} : 0); }
    function patrimonio(p) {
      let g = gente(p);
      return p.moedas + (g > ${CUSTOS.brinde} ? g - ${CUSTOS.brinde} : 0) + [${CUSTOS.moto.join(', ')}][p.moto] + armas(p) + cartas(p) + itens(p) + estoque(p);
    }

    match /jogadores/{uid} {
      function corridaNova() { return getAfter(/databases/$(db)/documents/jogadores/$(uid)/partidas/$(novo().partida)).data; }
      function semCorrida() { return novo().partida == antes().partida && novo().creditos == antes().creditos && novo().tempo == antes().tempo; }
      // A corrida entra uma vez só, e o tempo corrido não passa do tempo de vida da conta.
      function comCorrida() {
        let c = corridaNova();
        return !exists(/databases/$(db)/documents/jogadores/$(uid)/partidas/$(novo().partida))
          && novo().creditos == antes().creditos + c.moedas + c.get('coracoes', 0) * ${CUSTOS.coracao} && novo().tempo == antes().tempo + c.duracao
          && novo().tempo * 1000 <= request.time.toMillis() - antes().criado.toMillis() + ${LIMITES.segundosDeFolga * 1000};
      }
      // O preço do apelido sai do que a conta já ganhou, então as moedas têm de cair junto.
      function pagouApelido() { return novo().partida == antes().partida && novo().tempo == antes().tempo && novo().creditos == antes().creditos - ${PRECO_DO_APELIDO}; }
      function formato() {
        return novo().keys().hasOnly(['progresso', 'creditos', 'tempo', 'partida', 'rev', 'criado', 'atualizado']) && novo().atualizado == request.time
          && progressoValido(novo().progresso) && patrimonio(novo().progresso) <= novo().creditos;
      }

      allow get: if eu(uid);
      allow create: if eu(uid) && formato() && novo().creditos <= ${LIMITES.transferenciaMaxima} && novo().tempo == 0 && novo().partida == '' && novo().rev == 1 && novo().criado == request.time
        && existsAfter(/databases/$(db)/documents/perfis/$(uid));
      allow update: if eu(uid) && formato() && novo().criado == antes().criado && novo().rev == antes().rev + 1 && (semCorrida() || comCorrida() || pagouApelido());
      allow delete: if eu(uid);

      // ---------- Partidas ----------

      match /partidas/{id} {
        function possivel(c) {
          return c.keys().hasOnly(['personagem', 'distancia', 'duracao', 'mortes', 'bosses', 'bossesFugidos', 'moedas', 'coracoes', 'quando']) && c.quando == request.time && c.personagem in ${ids(PERSONAGENS)}
            && inteiro(c.duracao, ${c.segundosMaximos}) && c.duracao >= 1 && inteiro(c.distancia, 9999999) && inteiro(c.mortes, 9999999) && inteiro(c.bosses, 9999) && inteiro(c.bossesFugidos, 9999) && inteiro(c.moedas, 9999999)
            && c.distancia <= c.duracao * ${c.metrosPorSegundo} + ${c.metrosDeFolga}
            && c.mortes <= c.duracao * ${c.inimigosPorSegundo} + ${c.inimigosDeFolga}
            && (c.bosses + c.bossesFugidos) * ${c.segundosPorBoss} <= c.duracao
            && c.moedas <= c.distancia * ${c.moedasPorMetro} + ${c.moedasDeFolga}
            // Corrida de versão antiga do jogo não tem este campo.
            && inteiro(c.get('coracoes', 0), ${c.coracoes}) && (c.get('coracoes', 0) == 0 || c.distancia >= ${c.metrosParaCoracao});
        }
        allow read: if eu(uid);
        // Só entra junto com o progresso e o perfil: ou grava tudo, ou nada.
        allow create: if eu(uid) && id.matches('^[a-z0-9]{16,40}$') && possivel(novo()) && doc(['jogadores', uid]).partida == id && doc(['perfis', uid]).partida == id;
        allow delete: if eu(uid);
      }
    }

    // ---------- Perfil público e rankings ----------

    match /perfis/{uid} {
      function formatoPublico() {
        return novo().keys().hasOnly(['apelido', 'personagem', 'distancia', 'mortes', 'bosses', 'totalMortes', 'corridas', 'partida', 'desde'])
          && novo().apelido is string && novo().apelido.matches('${PADRAO_DO_APELIDO}') && novo().personagem in ${ids(PERSONAGENS)}
          && doc(['apelidos', novo().apelido.lower()]).uid == uid;
      }
      function recorde(campo, valor) { return novo()[campo] == (valor > antes()[campo] ? valor : antes()[campo]); }
      function mesmosNumeros() { return novo().diff(antes()).affectedKeys().hasOnly(['apelido', 'personagem']); }
      function mesmoApelido() { return novo().apelido == antes().apelido; }
      // Trocar custa caro. Só o dono do jogo troca sem pagar.
      function trocaPaga() { return eu('${UID_DO_ADM}') || doc(['jogadores', uid]).creditos == get(/databases/$(db)/documents/jogadores/$(uid)).data.creditos - ${PRECO_DO_APELIDO}; }
      function daCorrida() {
        let c = getAfter(/databases/$(db)/documents/jogadores/$(uid)/partidas/$(novo().partida)).data;
        return novo().partida != antes().partida && doc(['jogadores', uid]).partida == novo().partida && !exists(/databases/$(db)/documents/jogadores/$(uid)/partidas/$(novo().partida))
          && recorde('distancia', c.distancia) && recorde('mortes', c.mortes) && recorde('bosses', c.bosses)
          && novo().totalMortes == antes().totalMortes + c.mortes && novo().corridas == antes().corridas + 1 && novo().desde == antes().desde;
      }
      allow get: if true;
      allow list: if request.query.limit <= ${LIMITES.posicaoMaxima};
      allow create: if eu(uid) && formatoPublico() && novo().distancia == 0 && novo().mortes == 0 && novo().bosses == 0 && novo().totalMortes == 0 && novo().corridas == 0 && novo().partida == '' && novo().desde == request.time
        && existsAfter(/databases/$(db)/documents/jogadores/$(uid));
      allow update: if eu(uid) && formatoPublico() && (mesmoApelido() ? (mesmosNumeros() || daCorrida()) : (mesmosNumeros() && trocaPaga()));
      allow delete: if eu(uid);
    }

    // Um documento por apelido: criar falha se ele já tiver dono.
    match /apelidos/{chave} {
      function perfilDepois() { return getAfter(/databases/$(db)/documents/perfis/$(request.auth.uid)).data; }
      allow get: if true;
      allow create: if eu(novo().uid) && novo().keys().hasOnly(['uid']) && perfilDepois().apelido.lower() == chave;
      allow delete: if eu(antes().uid) && (!existsAfter(/databases/$(db)/documents/perfis/$(request.auth.uid)) || perfilDepois().apelido.lower() != chave);
    }
  }
}
`;
