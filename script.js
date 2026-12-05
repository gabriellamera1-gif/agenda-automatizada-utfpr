import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAgjEOBPiVF2AjcmN1psU3ayQGejoaYvtI",
  authDomain: "agenda-automatizada-4a225.firebaseapp.com",
  projectId: "agenda-automatizada-4a225",
  storageBucket: "agenda-automatizada-4a225.firebasestorage.app",
  messagingSenderId: "702018328967",
  appId: "1:702018328967:web:c14f324776a4089ebd9b22",
  measurementId: "G-FS58TZQMFF"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

// Elementos da interface
const telaLogin = document.getElementById("tela-login");
const telaAgenda = document.getElementById("tela-agenda");
const btnLoginGoogle = document.getElementById("btn-login-google");
const erroLogin = document.getElementById("erro-login");
const saudacaoUsuario = document.getElementById("saudacao-usuario");
const btnSair = document.getElementById("btn-sair");

const formAgenda = document.getElementById("form-agenda");
const inputData = document.getElementById("data");
const inputHorario = document.getElementById("horario");
const inputDuracao = document.getElementById("duracao");
const inputDescricao = document.getElementById("descricao");
const mensagemStatus = document.getElementById("mensagem-status");

const contadorCompromissos = document.getElementById("contador-compromissos");
const mensagemVazia = document.getElementById("mensagem-vazia");
const tabelaCompromissos = document.getElementById("tabela-compromissos");
const listaCompromissos = document.getElementById("lista-compromissos");

const modalConflito = document.getElementById("modal-conflito");
const textoConflito = document.getElementById("texto-conflito");
const btnManter = document.getElementById("btn-manter");
const btnSubstituir = document.getElementById("btn-substituir");

let usuarioAtual = null;
let compromissos = [];
let unsubscribeSnapshot = null;
let pendenciaConflito = null;

function mostrarErroLogin(msg) {
  erroLogin.textContent = msg;
  erroLogin.classList.remove("oculto");
}

function esconderErroLogin() {
  erroLogin.textContent = "";
  erroLogin.classList.add("oculto");
}

function mostrarStatus(msg, tipo = "sucesso") {
  mensagemStatus.textContent = msg;
  mensagemStatus.className = `mensagem-status ${tipo === "erro" ? "status-erro" : "status-sucesso"}`;
  mensagemStatus.classList.remove("oculto");
}

function esconderStatus() {
  mensagemStatus.classList.add("oculto");
}

// Converte "YYYY-MM-DD" + "HH:MM" e duração em minutos para timestamps (ms)
function calcularIntervalo(dataStr, horarioStr, duracaoMin) {
  const [ano, mes, dia] = dataStr.split("-").map(Number);
  const [hora, minuto] = horarioStr.split(":").map(Number);
  const inicio = new Date(ano, mes - 1, dia, hora, minuto, 0, 0).getTime();
  const fim = inicio + Number(duracaoMin) * 60 * 1000;
  return { inicio, fim };
}

function haSobreposicao(a, b) {
  return a.inicio < b.fim && b.inicio < a.fim;
}

function formatarDataBR(dataStr) {
  const [ano, mes, dia] = dataStr.split("-");
  return `${dia}/${mes}/${ano}`;
}

function formatarHorarioFim(horarioStr, duracaoMin) {
  const [hora, minuto] = horarioStr.split(":").map(Number);
  const totalMin = hora * 60 + minuto + Number(duracaoMin);
  const hFim = String(Math.floor((totalMin % 1440) / 60)).padStart(2, "0");
  const mFim = String(totalMin % 60).padStart(2, "0");
  return `${hFim}:${mFim}`;
}

function renderizarAgenda() {
  contadorCompromissos.textContent = String(compromissos.length);
  listaCompromissos.innerHTML = "";

  if (compromissos.length === 0) {
    mensagemVazia.classList.remove("oculto");
    tabelaCompromissos.classList.add("oculto");
    return;
  }

  mensagemVazia.classList.add("oculto");
  tabelaCompromissos.classList.remove("oculto");

  const ordenados = [...compromissos].sort((a, b) => a.inicio - b.inicio);

  for (const item of ordenados) {
    const tr = document.createElement("tr");

    const tdData = document.createElement("td");
    tdData.textContent = formatarDataBR(item.data);

    const tdHorario = document.createElement("td");
    const fimStr = formatarHorarioFim(item.horario, item.duracao);
    tdHorario.textContent = `${item.horario} – ${fimStr}`;

    const tdDuracao = document.createElement("td");
    tdDuracao.textContent = `${item.duracao} min`;

    const tdDesc = document.createElement("td");
    tdDesc.textContent = item.descricao;

    const tdAcao = document.createElement("td");
    const btnExcluir = document.createElement("button");
    btnExcluir.type = "button";
    btnExcluir.className = "btn-excluir";
    btnExcluir.textContent = "Excluir";
    btnExcluir.addEventListener("click", () => excluirCompromisso(item.id));
    tdAcao.appendChild(btnExcluir);

    tr.append(tdData, tdHorario, tdDuracao, tdDesc, tdAcao);
    listaCompromissos.appendChild(tr);
  }
}

function colecaoUsuario(uid) {
  return collection(db, "users", uid, "appointments");
}

function assinarCompromissosDoUsuario(uid) {
  if (unsubscribeSnapshot) {
    unsubscribeSnapshot();
    unsubscribeSnapshot = null;
  }

  const q = query(colecaoUsuario(uid), orderBy("inicio", "asc"));
  unsubscribeSnapshot = onSnapshot(
    q,
    (snapshot) => {
      compromissos = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderizarAgenda();
    },
    (err) => {
      console.error("Erro ao ler Firestore:", err);
      mostrarStatus("Não foi possível carregar sua agenda na nuvem. Verifique as regras do Firestore.", "erro");
    }
  );
}

async function salvarCompromisso(novo) {
  if (!usuarioAtual) return;
  await addDoc(colecaoUsuario(usuarioAtual.uid), novo);
  formAgenda.reset();
  inputDuracao.value = "60";
  mostrarStatus("Compromisso salvo na sua conta com sucesso.", "sucesso");
}

async function excluirCompromisso(id) {
  if (!usuarioAtual) return;
  try {
    await deleteDoc(doc(db, "users", usuarioAtual.uid, "appointments", id));
    mostrarStatus("Compromisso removido.", "sucesso");
  } catch (err) {
    console.error("Erro ao excluir:", err);
    mostrarStatus("Erro ao excluir compromisso.", "erro");
  }
}

function abrirModalConflito(novo, conflitante) {
  pendenciaConflito = { novo, conflitante };
  const fimExistente = formatarHorarioFim(conflitante.horario, conflitante.duracao);
  textoConflito.textContent =
    `O novo compromisso "${novo.descricao}" (${novo.horario}, ${novo.duracao} min) conflita com ` +
    `"${conflitante.descricao}" em ${formatarDataBR(conflitante.data)} das ${conflitante.horario} às ${fimExistente}.`;
  modalConflito.classList.remove("oculto");
}

function fecharModalConflito() {
  pendenciaConflito = null;
  modalConflito.classList.add("oculto");
}

btnManter.addEventListener("click", () => {
  fecharModalConflito();
  mostrarStatus("Novo agendamento cancelado; compromisso existente mantido.", "erro");
});

btnSubstituir.addEventListener("click", async () => {
  if (!pendenciaConflito || !usuarioAtual) return;
  const { novo, conflitante } = pendenciaConflito;
  fecharModalConflito();
  try {
    await deleteDoc(doc(db, "users", usuarioAtual.uid, "appointments", conflitante.id));
    await salvarCompromisso(novo);
  } catch (err) {
    console.error("Erro ao substituir:", err);
    mostrarStatus("Erro ao substituir compromisso.", "erro");
  }
});

formAgenda.addEventListener("submit", async (e) => {
  e.preventDefault();
  esconderStatus();

  if (!usuarioAtual) {
    mostrarErroLogin("Faça login com sua conta Google para agendar.");
    return;
  }

  const data = inputData.value;
  const horario = inputHorario.value;
  const duracao = Number(inputDuracao.value);
  const descricao = inputDescricao.value.trim();

  if (!data || !horario || !duracao || !descricao) {
    mostrarStatus("Preencha todos os campos corretamente.", "erro");
    return;
  }

  const { inicio, fim } = calcularIntervalo(data, horario, duracao);
  const novoCompromisso = { data, horario, duracao, descricao, inicio, fim };

  const conflitante = compromissos.find(
    (item) => item.data === data && haSobreposicao(novoCompromisso, item)
  );

  if (conflitante) {
    abrirModalConflito(novoCompromisso, conflitante);
    return;
  }

  try {
    await salvarCompromisso(novoCompromisso);
  } catch (err) {
    console.error("Erro ao salvar:", err);
    mostrarStatus("Erro ao salvar compromisso no Firestore.", "erro");
  }
});

btnLoginGoogle.addEventListener("click", async () => {
  esconderErroLogin();
  btnLoginGoogle.disabled = true;
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    console.error("Erro no login Google:", err);
    mostrarErroLogin("Não foi possível concluir o login com o Google. Tente novamente.");
  } finally {
    btnLoginGoogle.disabled = false;
  }
});

btnSair.addEventListener("click", async () => {
  await signOut(auth);
});

// Bloqueia a agenda até haver usuário Google autenticado
onAuthStateChanged(auth, (user) => {
  usuarioAtual = user;
  if (user) {
    telaLogin.classList.add("oculto");
    telaAgenda.classList.remove("oculto");
    saudacaoUsuario.textContent = `Olá, ${user.displayName || user.email}`;
    esconderStatus();
    assinarCompromissosDoUsuario(user.uid);
  } else {
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
    compromissos = [];
    renderizarAgenda();
    telaAgenda.classList.add("oculto");
    telaLogin.classList.remove("oculto");
  }
});
