// =========================================================
// 1. CONSTANTES DE CONFIGURAÇÃO E CHAVES DO LOCALSTORAGE
// =========================================================
const CHAVE_COMPROMISSOS = "agenda_utfpr_compromissos";
const CHAVE_SESSAO = "agenda_utfpr_sessao";

// Credenciais válidas para a demonstração do sistema
const USUARIO_DEMO = "admin@utfpr.edu.br";
const SENHA_DEMO = "1234";

// =========================================================
// 2. ESTADO DA APLICAÇÃO EM MEMÓRIA
// =========================================================
let compromissos = [];

// Variáveis temporárias usadas quando há conflito e o utilizador precisa decidir
let compromissoPendente = null;
let idsEmConflito = [];

// =========================================================
// 3. REFERÊNCIAS AOS ELEMENTOS DO HTML (DOM)
// =========================================================

// Elementos da Tela de Login
const telaLogin = document.getElementById("tela-login");
const formLogin = document.getElementById("form-login");
const inputLoginUsuario = document.getElementById("login-usuario");
const inputLoginSenha = document.getElementById("login-senha");
const erroLogin = document.getElementById("erro-login");

// Elementos da Tela Principal da Agenda
const telaAgenda = document.getElementById("tela-agenda");
const saudacaoUsuario = document.getElementById("saudacao-usuario");
const btnSair = document.getElementById("btn-sair");
const contadorCompromissos = document.getElementById("contador-compromissos");

// Elementos do Formulário e Feedback
const formAgenda = document.getElementById("form-agenda");
const inputData = document.getElementById("data");
const inputHorario = document.getElementById("horario");
const inputDuracao = document.getElementById("duracao");
const inputDescricao = document.getElementById("descricao");
const painelStatus = document.getElementById("mensagem-status");

// Elementos da Tabela
const mensagemVazia = document.getElementById("mensagem-vazia");
const tabelaCompromissos = document.getElementById("tabela-compromissos");
const listaCompromissos = document.getElementById("lista-compromissos");

// Elementos do Modal de Conflito
const modalConflito = document.getElementById("modal-conflito");
const textoConflito = document.getElementById("texto-conflito");
const btnManter = document.getElementById("btn-manter");
const btnSubstituir = document.getElementById("btn-substituir");

// =========================================================
// 4. CONTROLE DE LOGIN E SESSÃO (LOCALSTORAGE)
// =========================================================

/**
 * Verifica ao abrir a página se já existe um utilizador logado no LocalStorage.
 */
function verificarSessao() {
  const usuarioSalvo = localStorage.getItem(CHAVE_SESSAO);

  if (usuarioSalvo) {
    exibirAgenda(usuarioSalvo);
  } else {
    exibirLogin();
  }
}

/**
 * Mostra a tela de login e esconde a agenda.
 */
function exibirLogin() {
  telaAgenda.classList.add("oculto");
  telaLogin.classList.remove("oculto");
  formLogin.reset();
  erroLogin.classList.add("oculto");
}

/**
 * Mostra a agenda para o utilizador autenticado e carrega os compromissos.
 */
function exibirAgenda(usuario) {
  telaLogin.classList.add("oculto");
  telaAgenda.classList.remove("oculto");
  saudacaoUsuario.textContent = `Olá, ${usuario}`;

  carregarCompromissos();
  ordenarCompromissos();
  renderizarAgenda();
}

/**
 * Valida o formulário de login antes de liberar acesso ao sistema.
 */
function aoTentarLogin(evento) {
  evento.preventDefault();

  const usuarioDigitado = inputLoginUsuario.value.trim();
  const senhaDigitada = inputLoginSenha.value.trim();

  if (usuarioDigitado === "" || senhaDigitada === "") {
    erroLogin.textContent = "Preencha usuário e senha para entrar.";
    erroLogin.classList.remove("oculto");
    return;
  }

  // Confere se os dados batem com o acesso de demonstração
  if (usuarioDigitado === USUARIO_DEMO && senhaDigitada === SENHA_DEMO) {
    localStorage.setItem(CHAVE_SESSAO, usuarioDigitado);
    erroLogin.classList.add("oculto");
    exibirAgenda(usuarioDigitado);
  } else {
    erroLogin.textContent = "Usuário ou senha inválidos. Use o acesso de demonstração abaixo.";
    erroLogin.classList.remove("oculto");
  }
}

/**
 * Encerra a sessão no LocalStorage e retorna para a tela de login.
 */
function sairDoSistema() {
  localStorage.removeItem(CHAVE_SESSAO);
  ocultarMensagemStatus();
  fecharModalConflito();
  exibirLogin();
}

// =========================================================
// 5. PERSISTÊNCIA DOS COMPROMISSOS (LOCALSTORAGE)
// =========================================================

/**
 * Lê os compromissos salvos no LocalStorage e converte de texto JSON para array.
 */
function carregarCompromissos() {
  const dadosSalvos = localStorage.getItem(CHAVE_COMPROMISSOS);

  if (dadosSalvos) {
    compromissos = JSON.parse(dadosSalvos);
  } else {
    compromissos = [];
  }
}

/**
 * Converte a lista atual para texto JSON e grava no LocalStorage.
 */
function salvarCompromissos() {
  localStorage.setItem(CHAVE_COMPROMISSOS, JSON.stringify(compromissos));
}

// =========================================================
// 6. CÁLCULOS DE TEMPO E VALIDAÇÃO DE CONFLITO POR INTERVALO
// =========================================================

/**
 * Converte uma hora no formato "HH:MM" para minutos totais desde 00:00.
 * Exemplo: "13:30" -> (13 * 60) + 30 = 810 minutos.
 */
function converterParaMinutos(horarioTexto) {
  const partes = horarioTexto.split(":");
  const horas = Number(partes[0]);
  const minutos = Number(partes[1]);
  return horas * 60 + minutos;
}

/**
 * Converte minutos totais do dia de volta para o formato "HH:MM".
 * Exemplo: 840 -> "14:00".
 */
function converterParaHorario(minutosTotais) {
  const horas = Math.floor(minutosTotais / 60);
  const minutos = minutosTotais % 60;
  return `${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}`;
}

/**
 * Procura todos os compromissos na mesma data cujo intervalo se sobrepõe ao novo horário.
 * Regra matemática: inicioNovo < fimExistente && fimNovo > inicioExistente
 */
function buscarConflitos(dataNova, inicioNovo, fimNovo) {
  const encontrados = [];

  for (const existente of compromissos) {
    if (existente.data === dataNova) {
      const haSobreposicao =
        inicioNovo < existente.fimMinutos && fimNovo > existente.inicioMinutos;

      if (haSobreposicao) {
        encontrados.push(existente);
      }
    }
  }

  return encontrados;
}

/**
 * Ordena os compromissos em ordem cronológica (por data e minuto de início).
 */
function ordenarCompromissos() {
  compromissos.sort((a, b) => {
    if (a.data !== b.data) {
      return a.data < b.data ? -1 : 1;
    }
    return a.inicioMinutos - b.inicioMinutos;
  });
}

// =========================================================
// 7. SOM DE ALERTA DISCRETO (WEB AUDIO API)
// =========================================================

/**
 * Emite dois bipes curtos e suaves usando o sintetizador nativo do navegador,
 * sem precisar de nenhum arquivo de áudio externo.
 */
function tocarSomAlerta() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const contexto = new AudioCtx();
    const agora = contexto.currentTime;

    // Primeiro bipe curto
    const osc1 = contexto.createOscillator();
    const ganho1 = contexto.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(520, agora);
    ganho1.gain.setValueAtTime(0.08, agora);
    ganho1.gain.exponentialRampToValueAtTime(0.001, agora + 0.14);
    osc1.connect(ganho1);
    ganho1.connect(contexto.destination);
    osc1.start(agora);
    osc1.stop(agora + 0.14);

    // Segundo bipe curto logo após
    const osc2 = contexto.createOscillator();
    const ganho2 = contexto.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(420, agora + 0.16);
    ganho2.gain.setValueAtTime(0.08, agora + 0.16);
    ganho2.gain.exponentialRampToValueAtTime(0.001, agora + 0.32);
    osc2.connect(ganho2);
    ganho2.connect(contexto.destination);
    osc2.start(agora + 0.16);
    osc2.stop(agora + 0.32);
  } catch (erro) {
    // Caso o navegador bloqueie áudio automático, o sistema segue normalmente
  }
}

// =========================================================
// 8. ATUALIZAÇÃO DA INTERFACE (TABELA, CONTADOR E MENSAGENS)
// =========================================================

/**
 * Converte "AAAA-MM-DD" para o formato brasileiro "DD/MM/AAAA".
 */
function formatarDataBR(dataISO) {
  const partes = dataISO.split("-");
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

/**
 * Exibe uma mensagem de feedback abaixo do formulário.
 */
function exibirMensagemStatus(texto, tipo) {
  painelStatus.textContent = texto;
  painelStatus.className = "mensagem-status";

  if (tipo === "sucesso") {
    painelStatus.classList.add("status-sucesso");
  } else {
    painelStatus.classList.add("status-erro");
  }
}

/**
 * Limpa e esconde a mensagem de feedback.
 */
function ocultarMensagemStatus() {
  painelStatus.textContent = "";
  painelStatus.className = "mensagem-status oculto";
}

/**
 * Atualiza o contador do painel de resumo e desenha a tabela na tela.
 */
function renderizarAgenda() {
  // Atualiza o contador dinâmico no topo
  contadorCompromissos.textContent = compromissos.length;

  // Limpa as linhas antigas antes de reconstruir
  listaCompromissos.innerHTML = "";

  if (compromissos.length === 0) {
    mensagemVazia.style.display = "block";
    tabelaCompromissos.style.display = "none";
    return;
  }

  mensagemVazia.style.display = "none";
  tabelaCompromissos.style.display = "table";

  for (const item of compromissos) {
    const linha = document.createElement("tr");

    // Coluna 1: Data
    const colData = document.createElement("td");
    colData.textContent = formatarDataBR(item.data);

    // Coluna 2: Intervalo de Horário (ex: 13:00 - 14:00)
    const colHorario = document.createElement("td");
    colHorario.textContent = `${item.horarioInicio} - ${item.horarioFim}`;

    // Coluna 3: Duração
    const colDuracao = document.createElement("td");
    const badgeDuracao = document.createElement("span");
    badgeDuracao.className = "pill-duracao";
    badgeDuracao.textContent = `${item.duracao} min`;
    colDuracao.appendChild(badgeDuracao);

    // Coluna 4: Descrição do Compromisso
    const colDescricao = document.createElement("td");
    colDescricao.textContent = item.descricao;

    // Coluna 5: Botão Cancelar
    const colAcao = document.createElement("td");
    const btnCancelar = document.createElement("button");
    btnCancelar.type = "button";
    btnCancelar.className = "btn-cancelar";
    btnCancelar.textContent = "Cancelar";
    btnCancelar.addEventListener("click", () => cancelarCompromisso(item.id));
    colAcao.appendChild(btnCancelar);

    linha.appendChild(colData);
    linha.appendChild(colHorario);
    linha.appendChild(colDuracao);
    linha.appendChild(colDescricao);
    linha.appendChild(colAcao);

    listaCompromissos.appendChild(linha);
  }
}

// =========================================================
// 9. MODAL DE CONFLITO E AÇÕES (AGENDAR, MANTER, SUBSTITUIR, CANCELAR)
// =========================================================

/**
 * Abre o modal de alarme informando o compromisso em conflito e oferecendo a escolha.
 */
function abrirModalConflito(conflitos) {
  const primeiro = conflitos[0];
  let mensagem = `Agenda indisponível para este horário! Conflito detectado com o compromisso "${primeiro.descricao}" (${primeiro.horarioInicio} às ${primeiro.horarioFim}).`;

  // Caso o novo intervalo atinja mais de um compromisso antigo ao mesmo tempo
  if (conflitos.length > 1) {
    mensagem += ` (+${conflitos.length - 1} outro(s) compromisso(s) sobreposto(s) no mesmo período).`;
  }

  textoConflito.textContent = mensagem;
  modalConflito.classList.remove("oculto");
  tocarSomAlerta();
}

/**
 * Fecha o modal e limpa as variáveis temporárias da tentativa pendente.
 */
function fecharModalConflito() {
  modalConflito.classList.add("oculto");
  compromissoPendente = null;
  idsEmConflito = [];
}

/**
 * Processa o clique em "Verificar e Agendar".
 */
function aoEnviarAgenda(evento) {
  evento.preventDefault();

  const data = inputData.value;
  const horarioInicio = inputHorario.value;
  const duracao = Number(inputDuracao.value);
  const descricao = inputDescricao.value.trim();

  if (!data || !horarioInicio || duracao < 5 || descricao === "") {
    exibirMensagemStatus("Preencha todos os campos corretamente (duração mínima de 5 minutos).", "erro");
    return;
  }

  const inicioMinutos = converterParaMinutos(horarioInicio);
  const fimMinutos = inicioMinutos + duracao;

  // Impede que o compromisso ultrapasse 24:00 para manter o cálculo dentro do mesmo dia
  if (fimMinutos > 1440) {
    exibirMensagemStatus("O compromisso ultrapassa a meia-noite (24:00). Reduza a duração ou escolha outro início.", "erro");
    return;
  }

  const horarioFim = converterParaHorario(fimMinutos);

  const novoCompromisso = {
    id: Date.now(),
    data,
    horarioInicio,
    horarioFim,
    duracao,
    inicioMinutos,
    fimMinutos,
    descricao
  };

  // Verifica se o intervalo [inicioMinutos, fimMinutos] bate com algum já agendado
  const conflitos = buscarConflitos(data, inicioMinutos, fimMinutos);

  if (conflitos.length > 0) {
    // Guarda temporariamente para a decisão do utilizador no modal
    compromissoPendente = novoCompromisso;
    idsEmConflito = conflitos.map((item) => item.id);
    ocultarMensagemStatus();
    abrirModalConflito(conflitos);
    return;
  }

  // Sem conflito: salva diretamente
  compromissos.push(novoCompromisso);
  ordenarCompromissos();
  salvarCompromissos();
  renderizarAgenda();
  formAgenda.reset();
  exibirMensagemStatus("Agendado com sucesso", "sucesso");
}

/**
 * Botão 1 do modal: mantém o que já estava agendado e descarta o novo.
 */
function manterCompromissoAntigo() {
  fecharModalConflito();
  exibirMensagemStatus("Agendamento cancelado. O compromisso anterior foi mantido.", "erro");
}

/**
 * Botão 2 do modal: remove o(s) compromisso(s) antigo(s) em conflito e grava o novo.
 */
function substituirPeloNovo() {
  if (!compromissoPendente) return;

  // Remove os itens que entraram em conflito
  compromissos = compromissos.filter((item) => !idsEmConflito.includes(item.id));

  // Adiciona o novo compromisso, ordena e persiste no LocalStorage
  compromissos.push(compromissoPendente);
  ordenarCompromissos();
  salvarCompromissos();
  renderizarAgenda();

  formAgenda.reset();
  fecharModalConflito();
  exibirMensagemStatus("Compromisso substituído e agendado com sucesso", "sucesso");
}

/**
 * Remove um compromisso pelo botão "Cancelar" da tabela, liberando o horário.
 */
function cancelarCompromisso(idParaRemover) {
  compromissos = compromissos.filter((item) => item.id !== idParaRemover);
  salvarCompromissos();
  renderizarAgenda();
  ocultarMensagemStatus();
}

// =========================================================
// 10. EVENTOS E INICIALIZAÇÃO DO SISTEMA
// =========================================================
formLogin.addEventListener("submit", aoTentarLogin);
btnSair.addEventListener("click", sairDoSistema);
formAgenda.addEventListener("submit", aoEnviarAgenda);
btnManter.addEventListener("click", manterCompromissoAntigo);
btnSubstituir.addEventListener("click", substituirPeloNovo);

// Inicia verificando se já existe sessão salva no LocalStorage
verificarSessao();