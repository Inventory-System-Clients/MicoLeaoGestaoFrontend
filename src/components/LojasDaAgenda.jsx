import { useEffect, useRef, useState } from "react";
import api from "../services/api";
import { SelectBusca } from "./SelectBusca";
import { hojeBrasilia, mensagemDeErro } from "../utils/tarefas";

// "Lojas da agenda": as lojas que uma pessoa visitou (ou vai visitar) num dia
// ou período. Substitui "as lojas do roteiro" (desde 07/12/2026 as rotas
// viraram a agenda do dia). Usado para dividir gasto variável e filtrar
// relatórios. comDia: mostra o campo de dia (senão usa inicio/fim).
export function LojasDaAgenda({ inicio, fim, comDia = false, aoMudar, rotuloPessoa = "Pessoa" }) {
  const [pessoas, setPessoas] = useState([]);
  const [pessoa, setPessoa] = useState("");
  const [dia, setDia] = useState(hojeBrasilia());
  const [lojas, setLojas] = useState(null);
  const [erro, setErro] = useState("");
  const avisar = useRef(aoMudar);
  useEffect(() => {
    avisar.current = aoMudar;
  });

  useEffect(() => {
    api
      .get("/tarefas/opcoes")
      .then(({ data }) => setPessoas(Array.isArray(data?.usuarios) ? data.usuarios : []))
      .catch(() => setPessoas([]));
  }, []);

  const de = comDia ? dia : inicio || hojeBrasilia();
  const ate = comDia ? dia : fim || de;

  useEffect(() => {
    if (!pessoa) {
      avisar.current?.([]);
      return undefined;
    }
    let vivo = true;
    api
      .get("/agenda/lojas", { params: { usuarioId: pessoa, inicio: de, fim: ate } })
      .then(({ data }) => {
        if (!vivo) return;
        setErro("");
        setLojas(data.lojas || []);
        avisar.current?.((data.lojas || []).map((l) => String(l.id)));
      })
      .catch((error) => {
        if (!vivo) return;
        setLojas([]);
        setErro(mensagemDeErro(error, "Não foi possível ver a agenda."));
        avisar.current?.([]);
      });
    return () => {
      vivo = false;
    };
  }, [pessoa, de, ate]);

  return (
    <div className="space-y-2">
      <div className={comDia ? "grid grid-cols-1 gap-2 sm:grid-cols-2" : ""}>
        <SelectBusca
          opcoes={pessoas.map((p) => ({ valor: p.id, rotulo: p.nome }))}
          valor={pessoa}
          aoMudar={(valor) => {
            setPessoa(valor || "");
            setLojas(null);
          }}
          opcaoVazia={`${rotuloPessoa}: ninguém`}
          placeholder={`${rotuloPessoa} da agenda`}
        />
        {comDia && (
          <input
            type="date"
            value={dia}
            onChange={(e) => setDia(e.target.value || hojeBrasilia())}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
          />
        )}
      </div>
      {pessoa && (
        <p className="text-xs text-gray-500">
          {erro
            ? erro
            : lojas === null
              ? "Carregando..."
              : lojas.length
                ? `${lojas.length} loja(s) na agenda ${de === ate ? "no dia" : "no período"}: ${lojas.map((l) => l.nome).join(", ")}`
                : `Nenhuma visita a loja na agenda ${de === ate ? "nesse dia" : "nesse período"}.`}
        </p>
      )}
    </div>
  );
}

export default LojasDaAgenda;
