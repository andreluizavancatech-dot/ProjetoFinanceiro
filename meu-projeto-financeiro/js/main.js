import { db, collection, addDoc, deleteDoc, doc, onSnapshot } from "./firebase-config.js";

const LIMITE_ORCAMENTO_MENSAL = 3000.00;

const formatarMoeda = (valor) => {
    return new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL"
    }).format(valor || 0);
};

const extrairValorNumerico = (texto) => {
    if (!texto) return 0;
    const apenasDigitos = texto.replace(/\D/g, "");
    if (!apenasDigitos) return 0;
    return parseFloat(apenasDigitos) / 100;
};

// Seletores do DOM
const form = document.querySelector("#form-transacao");
const valorInput = document.querySelector("#valor");
const lista = document.querySelector("#lista-transacoes");
const badgeCount = document.querySelector("#badge-count");
const totalEntradasEl = document.querySelector("#total-entradas");
const totalSaidasEl = document.querySelector("#total-saidas");
const saldoFinalEl = document.querySelector("#saldo-final");
const filterBtns = document.querySelectorAll(".filter-btn");
const btnExportar = document.querySelector("#btn-exportar");
const budgetSpentEl = document.querySelector("#budget-spent");
const budgetLimitLabelEl = document.querySelector("#budget-limit-label");
const progressBarFill = document.querySelector("#progress-bar-fill");
const budgetStatusText = document.querySelector("#budget-status-text");
const btnSalvar = document.querySelector("#btn-salvar");
const filtroMesInput = document.querySelector("#filtro-mes");
const btnThemeToggle = document.querySelector("#btn-theme-toggle");
const themeIcon = document.querySelector("#theme-icon");

const transacoesCol = collection(db, "transacoes");

let todasTransacoes = [];
let filtroAtual = "todos";
let chartCategorias = null;
let chartTemporal = null;

// Inicializa o input de mês com o mês atual (YYYY-MM)
const dataAtual = new Date();
const anoAtual = dataAtual.getFullYear();
const mesAtualStr = String(dataAtual.getMonth() + 1).padStart(2, "0");
if (filtroMesInput) {
    filtroMesInput.value = `${anoAtual}-${mesAtualStr}`;
}

if (budgetLimitLabelEl) {
    budgetLimitLabelEl.textContent = formatarMoeda(LIMITE_ORCAMENTO_MENSAL);
}

// 1. Sistema de Tema (Claro / Escuro com rotação suave e alternância correta Lua/Sol)
if (btnThemeToggle) {
    btnThemeToggle.addEventListener("click", () => {
        btnThemeToggle.classList.add("rotating");
        setTimeout(() => btnThemeToggle.classList.remove("rotating"), 400);

        const htmlEl = document.documentElement;
        const currentTheme = htmlEl.getAttribute("data-theme");
        const newTheme = currentTheme === "dark" ? "light" : "dark";

        htmlEl.setAttribute("data-theme", newTheme);
        localStorage.setItem("apex_theme", newTheme);

        if (themeIcon) {
            const iconToSet = newTheme === "dark" ? "moon" : "sun";
            themeIcon.setAttribute("data-lucide", iconToSet);
            if (filtroMesInput) {
                filtroMesInput.style.colorScheme = newTheme;
            }
            if (window.lucide) window.lucide.createIcons();
        }
    });

    // Recuperar tema salvo ao carregar
    const savedTheme = localStorage.getItem("apex_theme");
    if (savedTheme) {
        document.documentElement.setAttribute("data-theme", savedTheme);
        if (themeIcon) {
            const iconToSet = savedTheme === "dark" ? "moon" : "sun";
            themeIcon.setAttribute("data-lucide", iconToSet);
            if (filtroMesInput) {
                filtroMesInput.style.colorScheme = savedTheme;
            }
        }
    }
}

// 2. Máscara de Moeda no Input
if (valorInput) {
    valorInput.addEventListener("input", (e) => {
        let apenasDigitos = e.target.value.replace(/\D/g, "");
        if (apenasDigitos === "") {
            e.target.value = "";
            return;
        }
        const numero = parseFloat(apenasDigitos) / 100;
        e.target.value = formatarMoeda(numero);
    });
}

// 3. Salvar Transação no Firestore
const salvarTransacao = async (evento) => {
    evento.preventDefault();

    const descricaoInput = document.querySelector("#descricao");
    const tipoInput = document.querySelector("#tipo");
    const categoriaEl = document.querySelector("#categoria");

    const descricao = descricaoInput ? descricaoInput.value.trim() : "";
    const tipo = tipoInput ? tipoInput.value : "despesa";
    const categoria = categoriaEl ? categoriaEl.value : "Outros";
    const valor = extrairValorNumerico(valorInput ? valorInput.value : "");

    if (!descricao) {
        alert("Por favor, preenche a descrição.");
        return;
    }

    if (isNaN(valor) || valor <= 0) {
        alert("Insere um valor válido superior a zero.");
        return;
    }

    try {
        if (btnSalvar) {
            btnSalvar.disabled = true;
            btnSalvar.innerHTML = `<span>A processar...</span>`;
        }

        await addDoc(transacoesCol, {
            descricao,
            valor: Number(valor.toFixed(2)),
            tipo,
            categoria,
            criadoEm: new Date().toISOString()
        });

        form.reset();
        if (valorInput) valorInput.value = "";
    } catch (erro) {
        console.error("Erro ao salvar no Firestore:", erro);
        alert("Erro ao comunicar com a base de dados.");
    } finally {
        if (btnSalvar) {
            btnSalvar.disabled = false;
            btnSalvar.innerHTML = `<span>Salvar Transação</span><i data-lucide="plus-circle"></i>`;
            if (window.lucide) window.lucide.createIcons();
        }
    }
};

// 4. Eliminar Transação
window.deletarTransacao = async (id) => {
    if (!confirm("Desejas realmente eliminar este registo?")) return;
    try {
        await deleteDoc(doc(db, "transacoes", id));
    } catch (erro) {
        console.error("Erro ao eliminar:", erro);
        alert("Erro ao eliminar o registo.");
    }
};

// 5. Obter Transações Filtradas por Mês Selecionado
const obterTransacoesFiltradasPorMes = () => {
    const mesFiltroStr = filtroMesInput ? filtroMesInput.value : "";
    return todasTransacoes.filter(tx => {
        if (!tx.criadoEm) return false;
        if (!mesFiltroStr) return true;
        return tx.criadoEm.startsWith(mesFiltroStr);
    });
};

// 6. Renderização da Lista e Filtros de Tipo
const renderizarLista = () => {
    if (!lista) return;
    lista.innerHTML = "";

    const transacoesMes = obterTransacoesFiltradasPorMes();
    const filtradas = transacoesMes.filter(tx => {
        if (filtroAtual === "todos") return true;
        return tx.tipo === filtroAtual;
    });

    if (filtradas.length === 0) {
        lista.innerHTML = `
      <div class="empty-state">
        <i data-lucide="inbox" style="width: 32px; height: 32px; margin-bottom: 8px;"></i>
        <p>Nenhuma transação encontrada neste período.</p>
      </div>
    `;
        if (window.lucide) window.lucide.createIcons();
        return;
    }

    filtradas.forEach(({ id, descricao, valor, tipo, categoria, criadoEm }) => {
        const item = document.createElement("li");
        item.className = `tx-item ${tipo}`;

        const isReceita = tipo === "receita";
        const iconName = isReceita ? "arrow-up-right" : "arrow-down-left";
        const prefix = isReceita ? "+" : "-";
        const dataFormatada = criadoEm ? new Date(criadoEm).toLocaleDateString("pt-BR") : "";

        item.innerHTML = `
      <div class="tx-left">
        <div class="tx-badge"><i data-lucide="${iconName}"></i></div>
        <div class="tx-info">
          <strong>${descricao}</strong>
          <span>${categoria || "Outros"} • ${dataFormatada}</span>
        </div>
      </div>
      <div class="tx-right">
        <div class="tx-amount">${prefix} ${formatarMoeda(valor)}</div>
        <button class="btn-delete" onclick="window.deletarTransacao('${id}')" title="Eliminar">
          <i data-lucide="trash-2" style="width: 16px; height: 16px;"></i>
        </button>
      </div>
    `;
        lista.appendChild(item);
    });

    if (window.lucide) window.lucide.createIcons();
};

// 7. Atualização dos Gráficos (Rosca e Linha Temporal)
const atualizarGraficos = () => {
    const transacoesMes = obterTransacoesFiltradasPorMes();

    const canvasCat = document.querySelector("#chart-categorias");
    if (canvasCat) {
        const ctxCat = canvasCat.getContext("2d");
        const despesasCat = {};
        transacoesMes
            .filter(tx => tx.tipo === "despesa")
            .forEach(tx => {
                const cat = tx.categoria || "Outros";
                despesasCat[cat] = (despesasCat[cat] || 0) + tx.valor;
            });

        const labelsCat = Object.keys(despesasCat);
        const dataCat = Object.values(despesasCat);

        if (chartCategorias) chartCategorias.destroy();

        chartCategorias = new Chart(ctxCat, {
            type: "doughnut",
            data: {
                labels: labelsCat.length ? labelsCat : ["Sem despesas"],
                datasets: [{
                    data: dataCat.length ? dataCat : [1],
                    backgroundColor: labelsCat.length ? ["#fb7185", "#38bdf8", "#fbbf24", "#a855f7", "#34d399", "#f97316", "#94a3b8"] : ["#334155"],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: "bottom", labels: { color: getComputedStyle(document.documentElement).getPropertyValue('--text-secondary'), boxWidth: 10, font: { size: 11 } } }
                }
            }
        });
    }

    const canvasTemp = document.querySelector("#chart-temporal");
    if (canvasTemp) {
        const ctxTemp = canvasTemp.getContext("2d");
        const diasAcumulados = {};

        const ordenadas = [...transacoesMes].sort((a, b) => new Date(a.criadoEm) - new Date(b.criadoEm));
        let saldoCorr = 0;
        const labelsTemp = [];
        const dataTemp = [];

        ordenadas.forEach(tx => {
            const dia = new Date(tx.criadoEm).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
            if (tx.tipo === "receita") saldoCorr += tx.valor;
            else saldoCorr -= tx.valor;

            diasAcumulados[dia] = saldoCorr;
        });

        for (const [dia, val] of Object.entries(diasAcumulados)) {
            labelsTemp.push(dia);
            dataTemp.push(val);
        }

        if (chartTemporal) chartTemporal.destroy();

        chartTemporal = new Chart(ctxTemp, {
            type: "line",
            data: {
                labels: labelsTemp.length ? labelsTemp : ["Início"],
                datasets: [{
                    label: "Saldo Acumulado",
                    data: dataTemp.length ? dataTemp : [0],
                    borderColor: "#38bdf8",
                    backgroundColor: "rgba(56, 189, 248, 0.1)",
                    fill: true,
                    tension: 0.3,
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: "#94a3b8", font: { size: 10 } }, grid: { display: false } },
                    y: { ticks: { color: "#94a3b8", font: { size: 10 } }, grid: { color: "rgba(255,255,255,0.05)" } }
                }
            }
        });
    }
};

// 8. Atualização de Resumos e Orçamento
const atualizarResumosEOrcamento = () => {
    const transacoesMes = obterTransacoesFiltradasPorMes();

    const receitas = transacoesMes.filter(t => t.tipo === "receita").reduce((acc, t) => acc + t.valor, 0);
    const despesas = transacoesMes.filter(t => t.tipo === "despesa").reduce((acc, t) => acc + t.valor, 0);
    const saldo = receitas - despesas;

    if (totalEntradasEl) totalEntradasEl.textContent = formatarMoeda(receitas);
    if (totalSaidasEl) totalSaidasEl.textContent = formatarMoeda(despesas);
    if (saldoFinalEl) {
        saldoFinalEl.textContent = formatarMoeda(saldo);
        saldoFinalEl.style.color = saldo >= 0 ? "var(--accent-blue)" : "var(--accent-expense)";
    }

    if (badgeCount) badgeCount.textContent = `${transacoesMes.length} ${transacoesMes.length === 1 ? 'item' : 'itens'}`;
    if (budgetSpentEl) budgetSpentEl.textContent = formatarMoeda(despesas);

    const percentualGasto = (despesas / LIMITE_ORCAMENTO_MENSAL) * 100;
    if (progressBarFill) {
        progressBarFill.style.width = `${Math.min(percentualGasto, 100)}%`;
        if (percentualGasto >= 90) {
            progressBarFill.style.background = "var(--accent-expense)";
            if (budgetStatusText) budgetStatusText.textContent = "Atenção: Orçamento próximo ou acima do limite!";
        } else {
            progressBarFill.style.background = "var(--accent-income)";
            if (budgetStatusText) budgetStatusText.textContent = "Orçamento sob controlo.";
        }
    }
};

// 9. Exportar para CSV
const exportarParaCSV = () => {
    const transacoesMes = obterTransacoesFiltradasPorMes();
    if (transacoesMes.length === 0) {
        alert("Não existem transações registadas para exportar no período selecionado.");
        return;
    }

    const cabecalho = "Descricao;Valor;Tipo;Categoria;Data\n";
    const linhas = transacoesMes.map(tx => {
        const data = tx.criadoEm ? new Date(tx.criadoEm).toLocaleDateString("pt-BR") : "";
        return `"${tx.descricao}";${tx.valor.toFixed(2)};"${tx.tipo}";"${tx.categoria || 'Outros'}";"${data}"`;
    }).join("\n");

    const blob = new Blob(["\uFEFF" + cabecalho + linhas], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `extrato_apex_${filtroMesInput.value || 'geral'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};

// Ouvintes de Eventos
if (form) form.addEventListener("submit", salvarTransacao);
if (btnExportar) btnExportar.addEventListener("click", exportarParaCSV);
if (filtroMesInput) filtroMesInput.addEventListener("change", () => {
    atualizarResumosEOrcamento();
    atualizarGraficos();
    renderizarLista();
});

filterBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        filterBtns.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        filtroAtual = btn.dataset.filter;
        renderizarLista();
    });
});

// Escuta em Tempo Real do Firebase Firestore
const escutarTransacoes = () => {
    onSnapshot(transacoesCol, (snapshot) => {
        todasTransacoes = [];
        snapshot.forEach((docSnap) => {
            todasTransacoes.push({ id: docSnap.id, ...docSnap.data() });
        });

        todasTransacoes.sort((a, b) => new Date(b.criadoEm || 0) - new Date(a.criadoEm || 0));

        atualizarResumosEOrcamento();
        atualizarGraficos();
        renderizarLista();
    });
};

escutarTransacoes();

if (window.lucide) {
    window.lucide.createIcons();
}