//#region src/lib/beneficiamento.ts
const LOJAS_BENEF = [
	"Amore Paiva",
	"Amore CD",
	"Flow CD"
];
const LOJA_COMPARTILHADO = "Compartilhado";
const METODOS = [
	{
		v: "tempo",
		l: "Tempo efetivo (preferencial)"
	},
	{
		v: "kgLiquido",
		l: "Kg líquidos produzidos"
	},
	{
		v: "kgBruto",
		l: "Kg brutos processados"
	},
	{
		v: "lotes",
		l: "Quantidade de lotes"
	},
	{
		v: "manual",
		l: "Percentual manual"
	},
	{
		v: "hibrido",
		l: "Híbrido (50% tempo + 50% kg líquido)"
	}
];
const uid = (p = "x") => p + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const hojeISO = () => {
	const d = /* @__PURE__ */ new Date();
	return (/* @__PURE__ */ new Date(d.getTime() - d.getTimezoneOffset() * 6e4)).toISOString().slice(0, 10);
};
const n0 = (v) => {
	const x = Number(v);
	return Number.isFinite(x) ? x : 0;
};
const div = (a, b) => b > 0 ? a / b : 0;
const dem = (p, c, f) => ({
	"Amore Paiva": p,
	"Amore CD": c,
	"Flow CD": f
});
function seedState() {
	const hoje = hojeISO();
	const mpFr = "mp-frango", mpBov = "mp-bovino", mpMoida = "mp-moida", mpSol = "mp-sol", mpBola = "mp-bola";
	const prot = (id, cod, nome, cat, corte, g, mp, comp, rend, tipo, d) => ({
		id,
		codigo: cod,
		nome,
		categoria: cat,
		corte,
		gramatura: g,
		unidade: "kg",
		mpId: mp,
		precoComprado: comp,
		rendimento: rend,
		tipo,
		embalagens: [],
		qtdPorEmbalagem: 1,
		validade: "",
		energia: 0,
		higienizacao: 0,
		insumos: 0,
		outros: 0,
		demanda: d,
		ativo: true,
		cotadoEm: comp > 0 ? "2026-11-30" : ""
	});
	return {
		v: 1,
		params: {
			diasMes: 22,
			diasSemana: 5,
			semanas: 4,
			jornadaHoras: 8,
			metaKgDia: 35,
			margemEstreitaPct: 5,
			tolPerdaPP: 2,
			validadeCotacaoDias: 30,
			nColaboradores: 1
		},
		materias: [
			{
				id: mpFr,
				nome: "Peito de frango",
				preco: 15.89,
				atualizadoEm: "2026-11-30"
			},
			{
				id: mpBov,
				nome: "Carne bovina (corte p/ bife e cubos)",
				preco: 39.4,
				atualizadoEm: "2026-11-30"
			},
			{
				id: mpMoida,
				nome: "Carne p/ moer",
				preco: 0,
				atualizadoEm: ""
			},
			{
				id: mpSol,
				nome: "Carne p/ carne de sol",
				preco: 0,
				atualizadoEm: ""
			},
			{
				id: mpBola,
				nome: "Bola p/ carne seca",
				preco: 0,
				atualizadoEm: ""
			}
		],
		cotacoes: [],
		historico: [{
			id: "h1",
			mpId: mpFr,
			preco: 15.89,
			data: "2026-11-30"
		}, {
			id: "h2",
			mpId: mpBov,
			preco: 39.4,
			data: "2026-11-30"
		}],
		embalagens: [
			{
				id: "e-vacuo",
				codigo: "EMB-001",
				nome: "Saco a vácuo",
				tipo: "Saco / vácuo",
				fornecedor: "",
				custo: 0,
				unidade: "un",
				qtdPorCompra: 1
			},
			{
				id: "e-etiq",
				codigo: "EMB-002",
				nome: "Etiqueta de rastreio",
				tipo: "Etiqueta",
				fornecedor: "",
				custo: 0,
				unidade: "un",
				qtdPorCompra: 1
			},
			{
				id: "e-bandeja",
				codigo: "EMB-003",
				nome: "Bandeja + filme",
				tipo: "Bandeja / filme",
				fornecedor: "",
				custo: 0,
				unidade: "un",
				qtdPorCompra: 1
			}
		],
		proteinas: [
			prot("p-bf100", "PROT-001", "Bife de frango 100 g", "Frango", "Peito", 100, mpFr, 24.99, 85, "Bifes", dem(10, 24, 14)),
			prot("p-bf120", "PROT-002", "Bife de frango 120 g", "Frango", "Peito", 120, mpFr, 24.99, 85, "Bifes", dem(10, 18, 22)),
			prot("p-bb100", "PROT-003", "Bife bovino 100 g", "Bovino", "Corte p/ bife", 100, mpBov, 54, 80, "Bifes", dem(15, 12, 0)),
			prot("p-bb120", "PROT-004", "Bife bovino 120 g", "Bovino", "Corte p/ bife", 120, mpBov, 54, 80, "Bifes", dem(25, 18, 23)),
			prot("p-bcubo", "PROT-005", "Carne bovina em cubos", "Bovino", "Cubos", 0, mpBov, 54, 80, "Cubos", dem(11, 0, 10)),
			prot("p-fcubo", "PROT-006", "Frango em cubos", "Frango", "Cubos", 0, mpFr, 0, 85, "Cubos", dem(5, 13, 0)),
			prot("p-moida", "PROT-007", "Carne moída", "Bovino", "Moagem", 0, mpMoida, 0, 90, "Moagem", dem(0, 20, 0)),
			prot("p-sol", "PROT-008", "Carne p/ carne de sol", "Bovino", "Manta", 0, mpSol, 0, 85, "Corte", dem(5, 0, 6)),
			prot("p-bola", "PROT-009", "Bola p/ carne seca", "Bovino", "Bola", 0, mpBola, 0, 85, "Corte", dem(0, 5, 0))
		],
		colaboradores: [{
			id: "c-central",
			nome: "Colaborador do beneficiamento (Central)",
			salario: 1776.5,
			encargos: 515.11,
			beneficios: 291.5,
			transporte: 400,
			outros: -49.59,
			ativo: true
		}],
		jornadas: [],
		audit: [{
			id: "a0",
			ts: (/* @__PURE__ */ new Date()).toISOString(),
			user: "Sistema",
			acao: "Carga inicial",
			detalhe: "Parâmetros do Estudo de Beneficiamento de 30/11/2026 (" + hoje + ")"
		}]
	};
}
function exemploJornada(s, user = "Exemplo") {
	const c = s.colaboradores[0];
	const L = (pid, bruto, liq, min, loja, lote) => ({
		id: uid("l"),
		proteinaId: pid,
		lote,
		loja,
		kgBruto: bruto,
		kgLiquido: liq,
		aparas: Math.max(0, +(bruto - liq).toFixed(2)),
		perdaExtra: 0,
		unidades: 0,
		gramReal: 0,
		minutos: min,
		embalagensRs: 0,
		insumosRs: 0,
		manualPct: 0,
		precoMP: 0,
		obs: "EXEMPLO DIDÁTICO — substituir pela produção real"
	});
	return {
		id: uid("j"),
		data: hojeISO(),
		colabId: c ? c.id : "",
		metodo: "tempo",
		horas: 8,
		conferente: "",
		fechada: false,
		criadoPor: user,
		criadoEm: (/* @__PURE__ */ new Date()).toISOString(),
		linhas: [
			L("p-bf100", 30, 25.5, 120, "Amore CD", "EX-001"),
			L("p-bf120", 35, 29.75, 120, "Flow CD", "EX-002"),
			L("p-bb120", 45, 36, 180, "Amore Paiva", "EX-003"),
			L("p-bcubo", 15, 12, 60, "Amore Paiva", "EX-004")
		]
	};
}
const custoMensalColab = (c) => n0(c.salario) + n0(c.encargos) + n0(c.beneficios) + n0(c.transporte) + n0(c.outros);
const custoDiaColab = (c, p) => div(custoMensalColab(c), p.diasMes);
const custoHoraColab = (c, p) => div(custoDiaColab(c, p), p.jornadaHoras);
const custoMOTotalMes = (s) => s.colaboradores.filter((c) => c.ativo).reduce((a, c) => a + custoMensalColab(c), 0);
const mpDe = (s, id) => s.materias.find((m) => m.id === id);
const protDe = (s, id) => s.proteinas.find((p) => p.id === id);
const colabDe = (s, id) => s.colaboradores.find((c) => c.id === id);
function embalagemPorKg(s, p) {
	return (p.embalagens || []).reduce((a, u) => {
		const e = s.embalagens.find((x) => x.id === u.embId);
		return a + (e ? div(n0(e.custo), n0(e.qtdPorCompra) || 1) * n0(u.qtdPorKg) : 0);
	}, 0);
}
const extrasPorKg = (s, p) => embalagemPorKg(s, p) + n0(p.energia) + n0(p.higienizacao) + n0(p.insumos) + n0(p.outros);
function diasDesde(iso) {
	if (!iso) return 9999;
	return Math.floor((Date.now() - (/* @__PURE__ */ new Date(iso + "T12:00:00")).getTime()) / 864e5);
}
function pesoLinha(l, m) {
	switch (m) {
		case "tempo": return n0(l.minutos);
		case "kgLiquido": return n0(l.kgLiquido);
		case "kgBruto": return n0(l.kgBruto);
		case "lotes": return 1;
		case "manual": return n0(l.manualPct);
		default: return 0;
	}
}
function ratearMO(s) {
	const out = /* @__PURE__ */ new Map();
	const grupos = /* @__PURE__ */ new Map();
	s.jornadas.forEach((j) => j.linhas.forEach((l) => {
		const k = j.colabId + "|" + j.data;
		if (!grupos.has(k)) grupos.set(k, []);
		grupos.get(k).push({
			j,
			l
		});
	}));
	grupos.forEach((itens, k) => {
		const colab = colabDe(s, k.split("|")[0]);
		const custo = colab ? custoDiaColab(colab, s.params) : 0;
		const metodo = itens[0].j.metodo;
		let pesos;
		if (metodo === "hibrido") {
			const t = itens.map((i) => n0(i.l.minutos)), q = itens.map((i) => n0(i.l.kgLiquido));
			const st = t.reduce((a, b) => a + b, 0), sq = q.reduce((a, b) => a + b, 0);
			pesos = itens.map((_, i) => .5 * div(t[i], st || 1) + .5 * div(q[i], sq || 1));
		} else pesos = itens.map((i) => pesoLinha(i.l, metodo));
		let soma = pesos.reduce((a, b) => a + b, 0);
		if (soma <= 0) {
			pesos = itens.map((i) => n0(i.l.kgLiquido) || 1);
			soma = pesos.reduce((a, b) => a + b, 0);
		}
		itens.forEach((i, idx) => {
			const pct = soma > 0 ? pesos[idx] / soma : 0;
			out.set(i.l.id, {
				pct,
				mo: custo * pct
			});
		});
	});
	return out;
}
function calcLinhas(s) {
	const rat = ratearMO(s);
	const out = [];
	s.jornadas.forEach((j) => j.linhas.forEach((l) => {
		const prot = protDe(s, l.proteinaId);
		const mat = prot ? mpDe(s, prot.mpId) : void 0;
		const precoMP = n0(l.precoMP) || n0(mat?.preco);
		const bruto = n0(l.kgBruto), liq = n0(l.kgLiquido);
		const perdaKg = Math.max(0, bruto - liq);
		const r = rat.get(l.id) || {
			mo: 0,
			pct: 0
		};
		const mp = bruto * precoMP;
		const embCad = prot ? embalagemPorKg(s, prot) * liq : 0;
		const emb = n0(l.embalagensRs) > 0 ? n0(l.embalagensRs) : embCad;
		const extras = (prot ? (n0(prot.energia) + n0(prot.higienizacao) + n0(prot.insumos) + n0(prot.outros)) * liq : 0) + n0(l.insumosRs);
		const total = mp + r.mo + emb + extras;
		const custoKg = div(total, liq);
		out.push({
			jornada: j,
			linha: l,
			prot,
			colab: colabDe(s, j.colabId),
			rend: div(liq, bruto) * 100,
			perdaKg,
			perdaPct: div(perdaKg, bruto) * 100,
			perdaRs: perdaKg * precoMP,
			precoMP,
			mp,
			mo: r.mo,
			moPct: r.pct,
			emb,
			extras,
			total,
			custoKg,
			custoUn: prot && prot.gramatura > 0 ? custoKg * prot.gramatura / 1e3 : 0
		});
	}));
	return out;
}
const DECISAO_INFO = {
	VANTAGEM: {
		l: "VANTAGEM INTERNA",
		sub: "Beneficiar compensa",
		cor: "#166534",
		bg: "#DCFCE7"
	},
	ESTREITA: {
		l: "MARGEM ESTREITA",
		sub: "Avaliar cenário",
		cor: "#92400E",
		bg: "#FEF3C7"
	},
	COMPRAR: {
		l: "COMPRAR PRONTO",
		sub: "Sem vantagem interna",
		cor: "#991B1B",
		bg: "#FEE2E2"
	},
	SEM_COTACAO: {
		l: "SEM COTAÇÃO",
		sub: "Falta informação",
		cor: "#4B5563",
		bg: "#E5E7EB"
	}
};
function volumeMes(p, s, loja) {
	return (loja ? n0(p.demanda?.[loja]) : Object.values(p.demanda || {}).reduce((a, b) => a + n0(b), 0)) * s.params.semanas;
}
const cotado = (s, p) => p.ativo && n0(p.precoComprado) > 0 && n0(mpDe(s, p.mpId)?.preco) > 0 && n0(p.rendimento) > 0;
function capacidade(s) {
	const nColab = Math.max(1, s.colaboradores.filter((c) => c.ativo).length || n0(s.params.nColaboradores) || 1);
	const capDia = s.params.metaKgDia * nColab;
	const capMes = capDia * s.params.diasMes;
	const ativos = s.proteinas.filter((p) => p.ativo);
	const demandaMes = ativos.reduce((a, p) => a + volumeMes(p, s), 0);
	const demandaCotadaMes = ativos.filter((p) => cotado(s, p)).reduce((a, p) => a + volumeMes(p, s), 0);
	const moMes = custoMOTotalMes(s);
	const kgProdMes = Math.min(capMes, demandaCotadaMes);
	return {
		capDia,
		capSem: capDia * s.params.diasSemana,
		capMes,
		demandaMes,
		demandaCotadaMes,
		demandaSemana: demandaMes / (s.params.semanas || 1),
		kgProdMes,
		deficitMes: Math.max(0, demandaCotadaMes - capMes),
		colabNecessarios: Math.ceil(div(demandaCotadaMes, s.params.metaKgDia * s.params.diasMes)),
		moKgEstimado: div(moMes, kgProdMes),
		moMes
	};
}
const dentro = (d, f) => (!f.ini || d >= f.ini) && (!f.fim || d <= f.fim);
function linhasFiltradas(s, f = {}) {
	return calcLinhas(s).filter((c) => dentro(c.jornada.data, f) && (!f.loja || c.linha.loja === f.loja) && (!f.colabId || c.jornada.colabId === f.colabId) && (!f.protId || c.linha.proteinaId === f.protId));
}
function custoProteina(s, p, linhas) {
	const mat = mpDe(s, p.mpId);
	const preco = n0(mat?.preco);
	const cap = capacidade(s);
	const rows = (linhas || calcLinhas(s)).filter((c) => c.linha.proteinaId === p.id && n0(c.linha.kgLiquido) > 0);
	const kgReal = rows.reduce((a, c) => a + n0(c.linha.kgLiquido), 0);
	const real = kgReal > 0;
	const brutoReal = rows.reduce((a, c) => a + n0(c.linha.kgBruto), 0);
	const rendUsado = real ? div(kgReal, brutoReal) * 100 : n0(p.rendimento);
	const mpAjKg = real ? div(rows.reduce((a, c) => a + c.mp, 0), kgReal) : n0(p.rendimento) > 0 ? preco / (p.rendimento / 100) : 0;
	const moKg = real ? div(rows.reduce((a, c) => a + c.mo, 0), kgReal) : cap.moKgEstimado;
	const embKg = real ? div(rows.reduce((a, c) => a + c.emb, 0), kgReal) : embalagemPorKg(s, p);
	const extrasKg = real ? div(rows.reduce((a, c) => a + c.extras, 0), kgReal) : n0(p.energia) + n0(p.higienizacao) + n0(p.insumos) + n0(p.outros);
	const custoKg = mpAjKg + moKg + embKg + extrasKg;
	const comprado = n0(p.precoComprado);
	const temCot = comprado > 0 && preco > 0 && n0(p.rendimento) > 0;
	const ecoKg = temCot ? comprado - custoKg : 0;
	const pctRed = temCot ? div(ecoKg, comprado) * 100 : 0;
	let decisao = "SEM_COTACAO";
	if (temCot) decisao = pctRed >= s.params.margemEstreitaPct ? "VANTAGEM" : pctRed > 0 ? "ESTREITA" : "COMPRAR";
	const volMes = volumeMes(p, s);
	const outros = moKg + embKg + extrasKg;
	const pmaxPerda = temCot && comprado - outros > 0 ? (1 - preco / (comprado - outros)) * 100 : 0;
	return {
		prot: p,
		origem: real ? "real" : "estimado",
		mpAjKg,
		moKg,
		embKg,
		extrasKg,
		custoKg,
		custoUn: p.gramatura > 0 ? custoKg * p.gramatura / 1e3 : 0,
		custoPacote: custoKg * n0(p.qtdPorEmbalagem || 1) * (p.gramatura > 0 ? p.gramatura / 1e3 : 1),
		comprado,
		ecoKg,
		pctRed,
		decisao,
		rendUsado,
		pmaxPerda,
		mpPreco: preco,
		fornMP: mat?.fornecedor || "",
		fornPronto: p.fornecedorPronto || "",
		custoUnComprado: p.gramatura > 0 ? comprado * p.gramatura / 1e3 : 0,
		ecoUn: temCot && p.gramatura > 0 ? ecoKg * p.gramatura / 1e3 : 0,
		volMes,
		ecoMes: temCot ? ecoKg * volMes : 0,
		compraMes: temCot ? comprado * volMes : 0,
		internoMes: temCot ? custoKg * volMes : 0,
		kgReal,
		lotes: new Set(rows.map((c) => c.linha.lote || c.linha.id)).size
	};
}
const custosTodas = (s) => {
	const L = calcLinhas(s);
	return s.proteinas.filter((p) => p.ativo).map((p) => custoProteina(s, p, L));
};
function resumo(s, f = {}) {
	const rows = linhasFiltradas(s, f).filter((c) => n0(c.linha.kgLiquido) > 0);
	const sum = (fn) => rows.reduce((a, c) => a + fn(c), 0);
	const kgLiquido = sum((c) => n0(c.linha.kgLiquido)), kgBruto = sum((c) => n0(c.linha.kgBruto));
	const custoTotal = sum((c) => c.total);
	const compraEq = sum((c) => n0(c.prot?.precoComprado) * n0(c.linha.kgLiquido) * (n0(c.prot?.precoComprado) > 0 ? 1 : 0));
	const custoComparavel = rows.filter((c) => n0(c.prot?.precoComprado) > 0).reduce((a, c) => a + c.total, 0);
	const dias = new Set(rows.map((c) => c.jornada.data + "|" + c.jornada.colabId)).size;
	const horas = rows.reduce((a, c) => a + n0(c.linha.minutos), 0) / 60;
	return {
		kgBruto,
		kgLiquido,
		perdaKg: Math.max(0, kgBruto - kgLiquido),
		perdaPct: div(Math.max(0, kgBruto - kgLiquido), kgBruto) * 100,
		perdaRs: sum((c) => c.perdaRs),
		custoTotal,
		mpTotal: sum((c) => c.mp),
		moTotal: sum((c) => c.mo),
		embTotal: sum((c) => c.emb),
		extrasTotal: sum((c) => c.extras),
		custoKgMedio: div(custoTotal, kgLiquido),
		moKg: div(sum((c) => c.mo), kgLiquido),
		rendMedio: div(kgLiquido, kgBruto) * 100,
		ecoLiquidaPeriodo: compraEq - custoComparavel,
		compraEquivalente: compraEq,
		ecoPct: div(compraEq - custoComparavel, compraEq) * 100,
		nLinhas: rows.length,
		kgDia: div(kgLiquido, dias),
		kgHora: div(kgLiquido, horas),
		horas,
		dias
	};
}
function projecao(s, custos) {
	const cs = (custos || custosTodas(s)).filter((c) => c.decisao !== "SEM_COTACAO");
	const cap = capacidade(s);
	const compraMes = cs.reduce((a, c) => a + c.compraMes, 0);
	const internoMes = cs.reduce((a, c) => a + c.internoMes, 0);
	const kgMes = cs.reduce((a, c) => a + c.volMes, 0);
	const ecoBruta = cs.reduce((a, c) => a + (c.comprado - (c.custoKg - c.moKg)) * c.volMes, 0);
	const ecoBrutaKg = div(ecoBruta, kgMes);
	const moMes = cap.moMes;
	const peKgMes = div(moMes, ecoBrutaKg);
	return {
		compraMes,
		internoMes,
		ecoMes: compraMes - internoMes,
		ecoAno: (compraMes - internoMes) * 12,
		pct: div(compraMes - internoMes, compraMes) * 100,
		kgMes,
		ecoBrutaKg,
		moMes,
		peKgMes,
		peKgDia: div(peKgMes, s.params.diasMes),
		ecoLiquidaMes: ecoBruta - moMes
	};
}
function simular(s, e, kgDia) {
	const itens = s.proteinas.filter((p) => cotado(s, p)).map((p) => {
		const preco = n0(mpDe(s, p.mpId)?.preco) * (1 + e.dMP / 100);
		const rend = Math.min(100, Math.max(1, n0(p.rendimento) + e.dRend));
		const outros = extrasPorKg(s, p) * (1 + e.dExtras / 100);
		const comp = n0(p.precoComprado) * (1 + e.dComprado / 100);
		const vol = volumeMes(p, s);
		return {
			p,
			comp,
			var: preco / (rend / 100) + outros,
			vol
		};
	});
	const kgD = kgDia ?? e.kgDia;
	const demanda = itens.reduce((a, i) => a + i.vol, 0);
	const capMes = kgD * e.diasMes * Math.max(1, e.nColab);
	const kgProd = Math.min(capMes, demanda);
	const f = demanda > 0 ? kgProd / demanda : 0;
	const moMes = e.custoColab * Math.max(1, e.nColab);
	const comprar = itens.reduce((a, i) => a + i.comp * i.vol, 0);
	const varInt = itens.reduce((a, i) => a + i.var * i.vol, 0);
	const restante = itens.reduce((a, i) => a + i.comp * i.vol, 0) * (1 - f);
	const beneficiar = f * varInt + moMes + restante;
	const ecoBrutaKg = div(itens.reduce((a, i) => a + (i.comp - i.var) * i.vol, 0), demanda);
	const internoKg = div(f * varInt + moMes, kgProd);
	const gramMedia = itens.filter((i) => i.p.gramatura > 0);
	const gm = gramMedia.length ? gramMedia.reduce((a, i) => a + i.p.gramatura, 0) / gramMedia.length : 0;
	return {
		kgDia: kgD * Math.max(1, e.nColab),
		kgSem: kgD * Math.max(1, e.nColab) * s.params.diasSemana,
		kgMes: kgProd,
		moKg: div(moMes, kgProd),
		internoKg,
		internoUn: internoKg * gm / 1e3,
		totalComprar: comprar,
		totalBeneficiar: beneficiar,
		eco: comprar - beneficiar,
		pct: div(comprar - beneficiar, comprar) * 100,
		colabNec: Math.ceil(div(demanda, kgD * e.diasMes)),
		deficit: Math.max(0, demanda - capMes),
		excedente: Math.max(0, capMes - demanda),
		pe: div(moMes, ecoBrutaKg)
	};
}
const simPadrao = (s) => ({
	dMP: 0,
	dComprado: 0,
	dRend: 0,
	custoColab: custoMOTotalMes(s) / Math.max(1, s.colaboradores.filter((c) => c.ativo).length),
	nColab: Math.max(1, s.colaboradores.filter((c) => c.ativo).length),
	kgDia: s.params.metaKgDia,
	diasMes: s.params.diasMes,
	dExtras: 0
});
const lojasDe = (s) => s.lojas && s.lojas.length ? s.lojas : [...LOJAS_BENEF];
function porLoja(s, custos, lojas = lojasDe(s)) {
	const cs = custos || custosTodas(s);
	const real = calcLinhas(s);
	return lojas.map((loja) => {
		let kg = 0, mp = 0, mo = 0, emb = 0, extras = 0, compra = 0, kgCot = 0, custo = 0;
		cs.forEach((c) => {
			const v = volumeMes(c.prot, s, loja);
			kg += v;
			if (c.decisao === "SEM_COTACAO") return;
			kgCot += v;
			c.rendUsado > 0 && c.rendUsado / 100;
			n0(mpDe(s, c.prot.mpId)?.preco);
			mp += c.mpAjKg * v;
			mo += c.moKg * v;
			emb += c.embKg * v;
			extras += c.extrasKg * v;
			compra += c.comprado * v;
			custo += c.custoKg * v;
		});
		const kgProduzido = real.filter((r) => r.linha.loja === loja).reduce((a, r) => a + n0(r.linha.kgLiquido), 0);
		return {
			loja,
			kgMes: kg,
			kgProduzido,
			mp,
			mo,
			emb,
			extras,
			custo,
			compra,
			eco: compra - custo,
			pct: div(compra - custo, compra) * 100,
			custoKg: div(custo, kgCot)
		};
	});
}
function alertas(s) {
	const A = [];
	const cs = custosTodas(s);
	const cap = capacidade(s);
	cs.forEach((c) => {
		if (c.decisao === "SEM_COTACAO") A.push({
			nivel: "aviso",
			msg: `${c.prot.nome}: sem cotação completa (preço da matéria-prima / do beneficiado / rendimento) — economia não calculada.`
		});
		else if (c.decisao === "COMPRAR") A.push({
			nivel: "erro",
			msg: `${c.prot.nome}: custo interno (R$ ${c.custoKg.toFixed(2)}/kg) supera o preço comprado (R$ ${c.comprado.toFixed(2)}/kg).`
		});
		else if (c.decisao === "ESTREITA") A.push({
			nivel: "aviso",
			msg: `${c.prot.nome}: margem estreita (${c.pctRed.toFixed(1)}%) — perda máxima para compensar ≈ ${c.pmaxPerda.toFixed(1)}%.`
		});
		if (c.origem === "real" && c.prot.rendimento > 0 && 100 - c.rendUsado > 100 - c.prot.rendimento + s.params.tolPerdaPP) A.push({
			nivel: "erro",
			msg: `${c.prot.nome}: perda real ${(100 - c.rendUsado).toFixed(1)}% acima do padrão (${(100 - c.prot.rendimento).toFixed(1)}%).`
		});
	});
	s.materias.forEach((m) => {
		const usada = s.proteinas.some((p) => p.mpId === m.id && p.ativo);
		if (usada && n0(m.preco) > 0 && diasDesde(m.atualizadoEm) > s.params.validadeCotacaoDias) A.push({
			nivel: "aviso",
			msg: `Preço desatualizado: ${m.nome} (última atualização ${m.atualizadoEm || "nunca"}).`
		});
		if (usada && n0(m.preco) <= 0) A.push({
			nivel: "aviso",
			msg: `Matéria-prima sem preço: ${m.nome}.`
		});
	});
	if (s.embalagens.length && s.embalagens.every((e) => n0(e.custo) <= 0)) A.push({
		nivel: "info",
		msg: "Embalagens/etiquetas cadastradas sem custo — custo final subestimado até preencher (aba Cadastros → Embalagens e insumos)."
	});
	if (!s.proteinas.some((p) => extrasPorKg(s, p) > 0)) A.push({
		nivel: "info",
		msg: "Nenhum custo de embalagem, energia, higienização ou insumo foi lançado nos produtos."
	});
	if (cap.deficitMes > 0) A.push({
		nivel: "erro",
		msg: `Capacidade insuficiente: déficit de ${cap.deficitMes.toFixed(0)} kg/mês (precisa de ${cap.colabNecessarios} colaborador(es) para ${cap.demandaCotadaMes.toFixed(0)} kg/mês).`
	});
	const vistos = /* @__PURE__ */ new Map();
	s.jornadas.forEach((j) => {
		const k = j.colabId + "|" + j.data;
		vistos.set(k, (vistos.get(k) || 0) + 1);
		if (!j.colabId || !colabDe(s, j.colabId)) A.push({
			nivel: "erro",
			msg: `Jornada de ${j.data} sem colaborador — custo de mão de obra não ratado.`
		});
		j.linhas.forEach((l) => {
			const p = protDe(s, l.proteinaId);
			if (n0(l.kgLiquido) > n0(l.kgBruto) && n0(l.kgBruto) > 0) A.push({
				nivel: "erro",
				msg: `${j.data} · ${p?.nome || "produto"} (lote ${l.lote || "—"}): peso líquido maior que o bruto.`
			});
			if (!l.loja) A.push({
				nivel: "aviso",
				msg: `${j.data} · ${p?.nome || "produto"}: sem loja/centro de custo.`
			});
			if (n0(l.kgBruto) <= 0 && n0(l.kgLiquido) > 0) A.push({
				nivel: "erro",
				msg: `${j.data} · ${p?.nome || "produto"}: peso bruto zerado (rendimento não calculável).`
			});
		});
		if (j.metodo === "manual") {
			const t = j.linhas.reduce((a, l) => a + n0(l.manualPct), 0);
			if (Math.abs(t - 100) > .01) A.push({
				nivel: "erro",
				msg: `Jornada ${j.data}: rateio manual soma ${t.toFixed(1)}% (deve somar 100%).`
			});
		}
	});
	vistos.forEach((q, k) => {
		if (q > 1) A.push({
			nivel: "info",
			msg: `Colaborador com ${q} jornadas em ${k.split("|")[1]}: o custo do dia foi unificado e dividido entre todas as linhas (sem duplicar).`
		});
	});
	const metaDia = s.params.metaKgDia;
	const porDia = /* @__PURE__ */ new Map();
	linhasFiltradas(s).forEach((c) => {
		const k = c.jornada.data + "|" + c.jornada.colabId;
		porDia.set(k, (porDia.get(k) || 0) + n0(c.linha.kgLiquido));
	});
	porDia.forEach((kg, k) => {
		if (kg < metaDia * .85) A.push({
			nivel: "aviso",
			msg: `Produtividade abaixo da meta em ${k.split("|")[0]}: ${kg.toFixed(1)} kg (meta ${metaDia} kg/dia).`
		});
	});
	return A;
}
function comAudit(s, user, acao, detalhe) {
	const a = {
		id: uid("a"),
		ts: (/* @__PURE__ */ new Date()).toISOString(),
		user,
		acao,
		detalhe
	};
	return {
		...s,
		audit: [a, ...s.audit || []].slice(0, 500)
	};
}
function normalizar(raw) {
	const base = seedState();
	if (!raw || typeof raw !== "object") return base;
	return {
		v: 1,
		params: {
			...base.params,
			...raw.params || {}
		},
		lojas: Array.isArray(raw.lojas) && raw.lojas.length ? raw.lojas : void 0,
		materias: Array.isArray(raw.materias) ? raw.materias : base.materias,
		cotacoes: Array.isArray(raw.cotacoes) ? raw.cotacoes : [],
		historico: Array.isArray(raw.historico) ? raw.historico : [],
		embalagens: Array.isArray(raw.embalagens) ? raw.embalagens : base.embalagens,
		proteinas: Array.isArray(raw.proteinas) ? raw.proteinas : base.proteinas,
		colaboradores: Array.isArray(raw.colaboradores) ? raw.colaboradores : base.colaboradores,
		jornadas: Array.isArray(raw.jornadas) ? raw.jornadas : [],
		audit: Array.isArray(raw.audit) ? raw.audit : []
	};
}
const brl = (v, d = 2) => "R$ " + n0(v).toLocaleString("pt-BR", {
	minimumFractionDigits: d,
	maximumFractionDigits: d
});
const kgf = (v, d = 1) => n0(v).toLocaleString("pt-BR", {
	minimumFractionDigits: d,
	maximumFractionDigits: d
}) + " kg";
const pct = (v, d = 1) => n0(v).toLocaleString("pt-BR", {
	minimumFractionDigits: d,
	maximumFractionDigits: d
}) + "%";
const nfmt = (v, d = 1) => n0(v).toLocaleString("pt-BR", {
	minimumFractionDigits: d,
	maximumFractionDigits: d
});
function analiseDiaria(s, f = {}) {
	const m = /* @__PURE__ */ new Map();
	linhasFiltradas(s, f).forEach((c) => {
		const d = c.jornada.data;
		const o = m.get(d) || {
			data: d,
			kgBruto: 0,
			kgLiquido: 0,
			perdaKg: 0,
			custo: 0,
			mo: 0,
			custoKg: 0,
			minutos: 0,
			kgHora: 0,
			colabs: 0,
			pctMeta: 0,
			compraEq: 0,
			eco: 0,
			linhas: []
		};
		const liq = n0(c.linha.kgLiquido), g = c.prot?.gramatura || 0, pc = n0(c.prot?.precoComprado);
		const compra = pc > 0 ? pc * liq : 0;
		o.kgBruto += n0(c.linha.kgBruto);
		o.kgLiquido += liq;
		o.perdaKg += c.perdaKg;
		o.custo += c.total;
		o.mo += c.mo;
		o.minutos += n0(c.linha.minutos);
		if (compra > 0) {
			o.compraEq += compra;
			o.eco += compra - c.total;
		}
		o.linhas.push({
			c,
			unidades: g > 0 ? n0(c.linha.unidades) || liq * 1e3 / g : 0,
			custoUn: c.custoUn,
			compraUn: g > 0 ? pc * g / 1e3 : 0,
			ecoUn: g > 0 && pc > 0 ? (pc - c.custoKg) * g / 1e3 : 0,
			ecoRs: compra > 0 ? compra - c.total : 0
		});
		m.set(d, o);
	});
	return Array.from(m.values()).map((o) => {
		const cols = new Set(o.linhas.map((l) => l.c.jornada.colabId)).size;
		return {
			...o,
			custoKg: div(o.custo, o.kgLiquido),
			kgHora: div(o.kgLiquido, o.minutos / 60),
			colabs: cols,
			pctMeta: div(o.kgLiquido, s.params.metaKgDia * Math.max(1, cols)) * 100
		};
	}).sort((a, b) => a.data < b.data ? 1 : -1);
}
const MODELOS_PRODUTO = [
	{
		id: "queijo",
		nome: "Queijo fatiado/porcionado 200 g",
		categoria: "Laticínios",
		corte: "Fatiado",
		tipo: "Fracionamento",
		gramatura: 200,
		rendimento: 97,
		mp: "Queijo (peça)"
	},
	{
		id: "batata",
		nome: "Batata palha porcionada 100 g",
		categoria: "Snacks / acompanhamentos",
		corte: "Porcionado",
		tipo: "Fracionamento",
		gramatura: 100,
		rendimento: 100,
		mp: "Batata palha (granel)"
	},
	{
		id: "camarao",
		nome: "Camarão limpo (descascado)",
		categoria: "Frutos do mar",
		corte: "Limpeza / descasque",
		tipo: "Limpeza",
		gramatura: 0,
		rendimento: 55,
		mp: "Camarão inteiro"
	},
	{
		id: "peixe",
		nome: "Filé de peixe porcionado 150 g",
		categoria: "Peixe",
		corte: "Filé",
		tipo: "Corte / filetagem",
		gramatura: 150,
		rendimento: 45,
		mp: "Peixe inteiro"
	},
	{
		id: "suino",
		nome: "Bisteca / lombo suíno porcionado",
		categoria: "Suíno",
		corte: "Porcionado",
		tipo: "Corte",
		gramatura: 150,
		rendimento: 85,
		mp: "Lombo suíno"
	},
	{
		id: "outro",
		nome: "",
		categoria: "",
		corte: "",
		tipo: "Beneficiamento",
		gramatura: 0,
		rendimento: 100,
		mp: ""
	}
];
//#endregion
export { DECISAO_INFO, LOJAS_BENEF, LOJA_COMPARTILHADO, METODOS, MODELOS_PRODUTO, alertas, analiseDiaria, brl, calcLinhas, capacidade, colabDe, comAudit, custoDiaColab, custoHoraColab, custoMOTotalMes, custoMensalColab, custoProteina, custosTodas, dentro, diasDesde, embalagemPorKg, exemploJornada, extrasPorKg, hojeISO, kgf, linhasFiltradas, lojasDe, mpDe, nfmt, normalizar, pct, porLoja, projecao, protDe, ratearMO, resumo, seedState, simPadrao, simular, uid, volumeMes };
