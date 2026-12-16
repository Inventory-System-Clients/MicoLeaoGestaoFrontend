import { useCallback, useEffect, useState } from "react";
import api from "../services/api";

// Notificação no celular (16/12/2026): ativa neste aparelho os avisos de
// alerta novo (o servidor confere o sino da pessoa a cada 5 minutos).

const suporta = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

const ehIphone = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
const instalado = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;

const nomeDoAparelho = () => {
  const ua = navigator.userAgent;
  const sistema = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone" : /Windows/i.test(ua) ? "Windows" : /Mac/i.test(ua) ? "Mac" : "Outro";
  const navegador = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "navegador";
  return `${sistema} · ${navegador}`;
};

const base64ParaBytes = (base64) => {
  const texto = atob((base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(texto, (c) => c.charCodeAt(0));
};

const registrar = () => navigator.serviceWorker.register("/sw.js");

export function NotificacoesCelular() {
  const [estado, setEstado] = useState("carregando"); // carregando | sem-suporte | iphone | bloqueado | desligado | ligado
  const [tipos, setTipos] = useState([]);
  const [escolhidos, setEscolhidos] = useState(null); // null = todos
  const [endpoint, setEndpoint] = useState("");
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);

  const conferir = useCallback(async () => {
    if (!suporta()) {
      setEstado(ehIphone() && !instalado() ? "iphone" : "sem-suporte");
      return;
    }
    try {
      const { data } = await api.get("/notificacoes-push/chave");
      setTipos(data.tipos || []);
      if (!data.tipos?.length) return setEstado("nada");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const registro = await navigator.serviceWorker.getRegistration("/");
      const inscricao = await registro?.pushManager.getSubscription();
      if (!inscricao) return setEstado("desligado");
      const { data: meu } = await api.get("/notificacoes-push/meu-aparelho", { params: { endpoint: inscricao.endpoint } });
      setEndpoint(inscricao.endpoint);
      setEscolhidos(meu.tipos);
      setEstado(meu.ativo ? "ligado" : "desligado");
    } catch {
      setEstado("sem-suporte");
    }
  }, []);

  useEffect(() => {
    conferir();
  }, [conferir]);

  const ativar = async () => {
    setOcupado(true);
    setAviso(null);
    try {
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") {
        setEstado(permissao === "denied" ? "bloqueado" : "desligado");
        return;
      }
      const { data } = await api.get("/notificacoes-push/chave");
      const registro = await registrar();
      await navigator.serviceWorker.ready;
      let inscricao = await registro.pushManager.getSubscription();
      if (!inscricao) {
        inscricao = await registro.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64ParaBytes(data.publicKey),
        });
      }
      const { data: salvo } = await api.post("/notificacoes-push/inscrever", {
        subscription: inscricao.toJSON(),
        tipos: escolhidos,
        aparelho: nomeDoAparelho(),
      });
      setEndpoint(inscricao.endpoint);
      setEscolhidos(salvo.tipos);
      setEstado("ligado");
      setAviso({ tipo: "ok", texto: "Notificações ativadas neste aparelho." });
    } catch (erro) {
      setAviso({ tipo: "erro", texto: erro.response?.data?.error || "Não foi possível ativar as notificações neste aparelho." });
    } finally {
      setOcupado(false);
    }
  };

  const desativar = async () => {
    setOcupado(true);
    setAviso(null);
    try {
      await api.post("/notificacoes-push/cancelar", { endpoint });
      const registro = await navigator.serviceWorker.getRegistration("/");
      await (await registro?.pushManager.getSubscription())?.unsubscribe();
      setEstado("desligado");
      setAviso({ tipo: "ok", texto: "Notificações desativadas neste aparelho." });
    } catch {
      setAviso({ tipo: "erro", texto: "Não foi possível desativar." });
    } finally {
      setOcupado(false);
    }
  };

  const testar = async () => {
    setOcupado(true);
    setAviso(null);
    try {
      await api.post("/notificacoes-push/testar", { endpoint });
      setAviso({ tipo: "ok", texto: "Enviada! Deve aparecer em alguns segundos." });
    } catch (erro) {
      setAviso({ tipo: "erro", texto: erro.response?.data?.error || "Não foi possível enviar o teste." });
    } finally {
      setOcupado(false);
    }
  };

  const marcado = (id) => escolhidos === null || escolhidos.includes(id);
  const alternarTipo = async (id) => {
    const atual = escolhidos === null ? tipos.map((t) => t.id) : escolhidos;
    const novo = atual.includes(id) ? atual.filter((t) => t !== id) : [...atual, id];
    const valor = novo.length === tipos.length ? null : novo;
    setEscolhidos(valor);
    if (estado === "ligado") {
      await api.put("/notificacoes-push/tipos", { endpoint, tipos: valor }).catch(() => {
        setAviso({ tipo: "erro", texto: "Não foi possível salvar a escolha." });
      });
    }
  };

  if (estado === "carregando" || estado === "nada") return null;

  const botao = "rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-60";

  return (
    <section className="mb-8 rounded-lg border border-orange-100 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-bold text-gray-900">
            📲 Notificações neste aparelho{" "}
            {estado === "ligado" && (
              <span className="ml-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">Ativadas</span>
            )}
          </p>
          <p className="text-sm text-gray-600">
            {estado === "ligado" && "Quando aparecer um alerta novo, chega uma notificação aqui, mesmo com o sistema fechado."}
            {estado === "desligado" && "Receba um aviso no celular quando aparecer um alerta novo, mesmo com o sistema fechado."}
            {estado === "bloqueado" &&
              "As notificações estão bloqueadas para este site. Libere nas configurações do navegador (cadeado ao lado do endereço → Notificações → Permitir) e volte aqui."}
            {estado === "iphone" &&
              "No iPhone, primeiro adicione o sistema à tela de início: no Safari toque em Compartilhar (□↑) → \"Adicionar à Tela de Início\". Depois abra pelo ícone e ative aqui."}
            {estado === "sem-suporte" && "Este navegador não recebe notificações. No celular, use o Chrome (Android) ou o app na tela de início (iPhone)."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {estado === "desligado" && (
            <button type="button" onClick={ativar} disabled={ocupado} className={`${botao} bg-primary text-white hover:bg-primary/90`}>
              {ocupado ? "Ativando..." : "🔔 Ativar notificações"}
            </button>
          )}
          {estado === "ligado" && (
            <>
              <button type="button" onClick={testar} disabled={ocupado} className={`${botao} border border-gray-300 bg-white text-gray-800 hover:bg-gray-50`}>
                Enviar teste
              </button>
              <button type="button" onClick={() => setAberto((v) => !v)} className={`${botao} border border-gray-300 bg-white text-gray-800 hover:bg-gray-50`}>
                Quais alertas {aberto ? "▲" : "▼"}
              </button>
              <button type="button" onClick={desativar} disabled={ocupado} className={`${botao} border border-red-200 bg-white text-red-700 hover:bg-red-50`}>
                Desativar
              </button>
            </>
          )}
        </div>
      </div>
      {aviso && (
        <p className={`mt-3 text-sm font-semibold ${aviso.tipo === "ok" ? "text-emerald-700" : "text-red-700"}`}>{aviso.texto}</p>
      )}
      {estado === "ligado" && aberto && (
        <div className="mt-4 grid grid-cols-1 gap-2 border-t border-gray-100 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {tipos.map((tipo) => (
            <label key={tipo.id} className="flex cursor-pointer items-center gap-2 text-sm text-gray-800">
              <input type="checkbox" checked={marcado(tipo.id)} onChange={() => alternarTipo(tipo.id)} className="h-4 w-4" />
              {tipo.icone} {tipo.label}
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
