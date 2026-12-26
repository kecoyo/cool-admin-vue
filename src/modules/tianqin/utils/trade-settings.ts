/**
 * 品种设置 - 交易操作工作台
 * 参考「交易操作工作台.html」的三步流程：定方向 → 等回调/反弹 → 找机会入场
 */

// 第3步 入场条件（5 条全满足，文案随做多/做空变化）
export const ENTRY_SIGNALS = [
	{
		key: 'macd',
		label: 'MACD',
		text: {
			long: '绿柱缩短',
			short: '红柱缩短',
			neutral: '绿柱缩短 / 红柱缩短'
		}
	},
	{
		key: 'kdj',
		label: 'KDJ',
		text: {
			long: '高位死叉',
			short: '低位金叉',
			neutral: '高位死叉 / 低位金叉'
		}
	},
	{
		key: 'rsi',
		label: 'RSI',
		text: {
			long: '上穿50',
			short: '下穿50',
			neutral: '上穿 / 下穿 50'
		}
	},
	{
		key: 'volume',
		label: '量能',
		text: {
			long: '缩量回调放量上涨',
			short: '缩量反弹放量下跌',
			neutral: '缩量回调放量上涨 / 缩量反弹放量下跌'
		}
	},
	{
		key: 'structure',
		label: '结构',
		text: {
			long: '60分钟突破阶段新高',
			short: '60分钟跌破阶段新低',
			neutral: '60分钟突破阶段新高 / 跌破阶段新低'
		}
	}
] as const;

// 随方向变化的界面文案
export const RSI50_TEXT = {
	long: '等回调，RSI(14) 上穿到 50 上方',
	short: '等反弹，RSI(14) 下穿到 50 下方',
	neutral: 'RSI(14) 上穿 / 下穿 50'
};

export const RSI50_MIN = {
	long: 'RSI(14) 尚未上穿到 50 上方',
	short: 'RSI(14) 尚未下穿到 50 下方',
	neutral: 'RSI(14) 尚未穿越 50'
};

// 第2步 标题与底部提示（随方向变化）
export const STEP2_TITLE = {
	long: '等回调',
	short: '等反弹',
	neutral: '等回调/反弹'
};

export const STEP2_HINT = {
	long: '回调到位：看 RSI(14)，上穿到 50 上方才算到位。',
	short: '反弹到位：看 RSI(14)，下穿到 50 下方才算到位。',
	neutral: '回调/反弹到位：看 RSI(14)，穿越 50 才算到位。'
};

export function byDir(map: { long: string; short: string; neutral: string }, dir: string): string {
	return (map as Record<string, string>)[dir] || map.neutral;
}

// 日线 MA20/MA60 方向选项
export const emaOptions = [
	{ label: 'MA20 > MA60 → 只做多', value: 'up' },
	{ label: 'MA20 < MA60 → 只做空', value: 'down' }
];

// 创建空白品种设置
export function blankTradeSettings() {
	return {
		ema: '',
		rsi50: false,
		entry: {
			macd: false,
			kdj: false,
			rsi: false,
			volume: false,
			structure: false
		},
		pos: 0,
		entryDate: '',
		note: ''
	};
}

// 规范化品种设置（兼容旧数据）
export function normalizeTradeSettings(o: any) {
	const b = blankTradeSettings();
	if (o) {
		if (o.ema === 'up' || o.ema === 'down') b.ema = o.ema;
		b.rsi50 = !!o.rsi50;
		if (o.entry) {
			ENTRY_SIGNALS.forEach(s => {
				if (o.entry[s.key] != null) b.entry[s.key] = !!o.entry[s.key];
			});
		}
		b.pos = o.pos ? 1 : 0;
		b.entryDate = o.entryDate == null ? '' : String(o.entryDate);
		b.note = o.note == null ? '' : String(o.note);
	}
	return b;
}

function dirOf(it: TradeSettings): string {
	return it.ema === 'up' ? 'long' : it.ema === 'down' ? 'short' : '';
}

export interface TradeSettings {
	ema: string;
	rsi50: boolean;
	entry: {
		macd: boolean;
		kdj: boolean;
		rsi: boolean;
		volume: boolean;
		structure: boolean;
	};
	pos: number;
	entryDate: string;
	note: string;
}

export interface EvaluateResult {
	level: string;
	label: string;
	dir: string;
	notes: [string, string][];
}

/**
 * 核心判定逻辑 - 根据品种设置生成操作建议
 */
export function evaluate(it: TradeSettings): EvaluateResult {
	const r: EvaluateResult = { level: 'idle', label: '待设置', dir: dirOf(it), notes: [] };

	// 持仓中：最高优先级
	if (it.pos) {
		r.level = 'hold';
		r.label = '★ 持仓中';
		r.notes.push([
			'ok',
			'已标记入场' +
				(it.entryDate ? `（${it.entryDate}）` : '') +
				' → 仓位 / 止损 / 出场交给量化软件'
		]);
		r.notes.push(['', '离场后点「清空设置（复位）」，重新等下一次回调']);
		return r;
	}

	// 第1步 方向
	if (!it.ema) {
		r.notes.push(['', '请先选择日线 MA20/MA60 方向']);
		return r;
	}
	const dir = dirOf(it);
	const isLong = dir === 'long';
	r.dir = dir;

	// 第2步 回调/反弹到位
	if (!it.rsi50) {
		r.level = 'wait';
		r.label = isLong ? '等待回调' : '等待反弹';
		r.notes.push(['', byDir(RSI50_MIN, dir) + ' → 继续等，不追']);
		return r;
	}
	r.notes.push(['ok', byDir(RSI50_TEXT, dir)]);

	// 第3步 入场 5 项条件全部满足
	const missing = ENTRY_SIGNALS.filter(s => !it.entry[s.key]);
	if (missing.length > 0) {
		r.level = 'wait';
		r.label = '等待入场';
		r.notes.push(['warn', `还差 ${missing.length} 项，5 条全满足，入场时机才算成立`]);
		return r;
	}
	r.notes.push(['ok', '入场 5 项条件全部满足，入场时机成立']);

	r.level = 'go';
	r.label = isLong ? '可以买入' : '可以卖出';
	r.notes.push(['ok', '入场条件齐备 → 一次性进场']);
	return r;
}

/**
 * 将操作建议结果格式化为文本（存入 remark 字段）
 */
export function formatAdvice(it: TradeSettings): string {
	const r = evaluate(it);
	let text = r.label;
	if (r.dir) {
		text += `（${r.dir === 'long' ? '做多' : '做空'}）`;
	}
	text += '\n';
	r.notes.forEach(x => {
		if (x[1]) text += `· ${x[1]}\n`;
	});
	if (r.level === 'go') {
		text += '执行：一次性进场，仓位/止损/出场由量化软件管理\n';
	} else if (r.level === 'hold') {
		text += '状态：持仓中，仓位/止损/出场由量化软件管理\n';
	}
	if (it.note?.trim()) {
		text += `备注：${it.note.trim()}\n`;
	}
	return text.trim();
}
