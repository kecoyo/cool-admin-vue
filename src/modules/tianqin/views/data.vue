<template>
	<cl-crud ref="Crud">
		<cl-row>
			<el-button type="warning" :loading="tasking" @click="onStartTask">
				<cl-svg name="icon-task" class="mr-[5px]" />
				{{ $t('启动更新任务') }}
			</el-button>
			<el-text v-if="latestMarketTime" type="info" class="ml-3">
				{{ $t('行情时间') }}：{{ latestMarketTime }}
			</el-text>
			<cl-flex1 />
			<cl-filter :label="$t('周趋势')">
				<cl-select
					v-model="weekTrendDirection"
					:options="options.trendDirection"
					prop="weekTrendDirection"
					:width="120"
				/>
			</cl-filter>
			<cl-filter :label="$t('周状态')">
				<cl-select
					v-model="weekTrendState"
					:options="options.trendState"
					prop="weekTrendState"
					:width="120"
				/>
			</cl-filter>
			<cl-filter :label="$t('日趋势')">
				<cl-select
					v-model="dayTrendDirection"
					:options="options.trendDirection"
					prop="dayTrendDirection"
					:width="120"
				/>
			</cl-filter>
			<cl-filter :label="$t('日状态')">
				<cl-select
					v-model="dayTrendState"
					:options="options.trendState"
					prop="dayTrendState"
					:width="120"
				/>
			</cl-filter>
			<cl-filter :label="$t('小时趋势')">
				<cl-select
					v-model="hourTrendDirection"
					:options="options.trendDirection"
					prop="hourTrendDirection"
					:width="120"
				/>
			</cl-filter>
			<cl-filter :label="$t('状态')">
				<cl-select v-model="status" :options="options.status" prop="status" :width="120" />
			</cl-filter>
			<cl-filter :label="$t('关注状态')">
				<cl-select
					v-model="isFollow"
					:options="options.follow"
					prop="isFollow"
					:width="120"
				/>
			</cl-filter>
			<!-- <cl-search-key :placeholder="$t('搜索名称、keyName')" /> -->
		</cl-row>

		<cl-row>
			<cl-table ref="Table" class="data-table" />
		</cl-row>

		<cl-row>
			<cl-flex1 />
			<cl-pagination />
		</cl-row>

		<cl-upsert ref="Upsert" />
	</cl-crud>

	<el-dialog
		v-model="remarkVisible"
		:title="remarkTitle"
		width="600px"
		:close-on-click-modal="false"
		destroy-on-close
	>
		<el-input
			v-model="remarkText"
			type="textarea"
			:rows="5"
			placeholder="备注：今天为什么这么判 / 执行情况 / 持仓量（OI）变化…"
		/>
		<template #footer>
			<el-button @click="remarkVisible = false">{{ $t('取消') }}</el-button>
			<el-button type="primary" :loading="remarkSaving" @click="onRemarkSubmit">
				{{ $t('确定') }}
			</el-button>
		</template>
	</el-dialog>
</template>

<script lang="tsx" setup>
defineOptions({
	name: 'tianqin-data'
});

import { ref, reactive, nextTick, defineComponent, computed, watch } from 'vue';
import { useCrud, useTable, useUpsert } from '@cool-vue/crud';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import dayjs from 'dayjs';
import {
	statusOptions,
	longShortDict,
	kdjSignalDict,
	trendStateDict,
	useStartTask,
	useAutoRefresh,
	useFilterCache
} from '../utils';
import {
	ENTRY_SIGNALS,
	emaOptions,
	blankTradeSettings,
	normalizeTradeSettings,
	evaluate,
	formatAdvice,
	byDir,
	STEP2_TITLE,
	STEP2_HINT,
	RSI50_TEXT,
	type TradeSettings
} from '../utils/trade-settings';

const { service } = useCool();
const { t } = useI18n();

// 选项
const options = reactive({
	trendDirection: longShortDict.map(({ type, ...rest }) => rest),
	trendState: trendStateDict.map(({ type, ...rest }) => rest),
	status: statusOptions,
	follow: [
		{ label: '已关注', value: 1 },
		{ label: '未关注', value: 0 }
	]
});

// 参数
const weekTrendDirection = ref('');
const weekTrendState = ref('');
const dayTrendDirection = ref('多头');
const dayTrendState = ref('');
const hourTrendDirection = ref('多头');
const status = ref(1);
const isFollow = ref('');

// 启动更新任务
const { tasking, onStartTask } = useStartTask(() =>
	service.tianqin.data.request({ url: '/startTask', method: 'POST' })
);

// cl-crud
const Crud = useCrud({
	service: service.tianqin.data,
	onRefresh(params, { next }) {
		next({
			...params,
			weekTrendDirection: weekTrendDirection.value,
			weekTrendState: weekTrendState.value,
			dayTrendDirection: dayTrendDirection.value,
			dayTrendState: dayTrendState.value,
			hourTrendDirection: hourTrendDirection.value,
			status: status.value,
			isFollow: isFollow.value
		});
	}
});

// 筛选条件缓存：进入页面时先恢复缓存条件，再加载列表数据
useFilterCache(
	'data',
	{
		weekTrendDirection,
		weekTrendState,
		dayTrendDirection,
		dayTrendState,
		hourTrendDirection,
		status,
		isFollow
	},
	() => {
		nextTick(() => Crud.value?.refresh({ size: 100 }));
	}
);

// 自动刷新（每5分钟）
useAutoRefresh(() => Crud.value?.refresh());

// 关注爱心图标路径（Element Plus 无内置爱心，两态共用保证尺寸一致）
const HEART_PATH =
	'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54z';

// cl-table
const Table = useTable({
	contextMenu: ['refresh'],
	columns: [
		{
			type: 'index',
			label: '#',
			width: 50,
			fixed: true
		},
		{
			label: t('主力合约'),
			minWidth: 180,
			align: 'left',
			render: (row, column, value, index) => {
				const followed = !!row.isFollow;
				return (
					<div class="follow-cell">
						<span class="follow-name">
							<el-text>{row.name}</el-text>
							<el-text type="info">({row.contractCode})</el-text>
						</span>
						<button
							type="button"
							class={['follow-btn', followed ? 'is-followed' : '']}
							title={followed ? '取消关注' : '关注'}
							onClick={(e: MouseEvent) => {
								e.stopPropagation();
								onToggleFollow(row);
							}}
						>
							<svg
								width="15"
								height="15"
								viewBox="0 0 24 24"
								fill={followed ? 'currentColor' : 'none'}
								stroke="currentColor"
								stroke-width="1.8"
							>
								<path d={HEART_PATH} />
							</svg>
						</button>
					</div>
				);
			},
			fixed: true
		},
		// {
		// 	label: t('当前价格'),
		// 	prop: 'price',
		// 	minWidth: 100
		// },
		{
			label: t('日趋势'),
			prop: 'dayTrendDirection',
			minWidth: 100,
			dict: longShortDict,
			sortable: 'desc'
		},
		{
			label: t('日状态'),
			prop: 'dayTrendState',
			minWidth: 100,
			dict: trendStateDict,
			sortable: 'desc'
		},
		{
			label: t('日KDJ'),
			prop: 'dayKdjSignal',
			minWidth: 100,
			dict: kdjSignalDict,
			sortable: 'desc'
		},
		{
			label: t('日趋势方向'),
			prop: 'dayTrendDirection2',
			minWidth: 100,
			dict: longShortDict,
			sortable: 'desc'
		},
		{
			label: t('日RSI'),
			prop: 'dayRsiValue',
			minWidth: 100,
			sortable: 'desc',
			render: (row: any) => {
				const rsi =
					row.dayRsiValue == null || row.dayRsiValue === ''
						? NaN
						: Number(row.dayRsiValue);
				const hit =
					(row.dayTrendDirection2 === '多头' && rsi <= 50) ||
					(row.dayTrendDirection2 === '空头' && rsi >= 50);
				const cross = row.dayRsiCross;
				if (cross === 'up' || cross === 'down') {
					const purple =
						(row.dayTrendDirection2 === '多头' && cross === 'up') ||
						(row.dayTrendDirection2 === '空头' && cross === 'down');
					return (
						<span>
							{purple ? (
								<span class="font-bold underline text-purple-600">
									{row.dayRsiValue}
								</span>
							) : (
								<el-text type="warning" class="font-bold underline">
									{row.dayRsiValue}
								</el-text>
							)}
							<el-text
								type={cross === 'up' ? 'danger' : 'success'}
								class="font-bold ml-1"
							>
								{cross === 'up' ? '↑50' : '↓50'}
							</el-text>
						</span>
					);
				}
				return hit ? (
					<el-text type="warning" class="font-bold underline">
						{row.dayRsiValue}
					</el-text>
				) : (
					row.dayRsiValue
				);
			}
		},
		{
			label: t('小时趋势'),
			prop: 'hourTrendDirection',
			minWidth: 100,
			dict: longShortDict,
			sortable: 'desc'
		},
		{
			label: t('小时CCI'),
			prop: 'hourCciValue',
			minWidth: 100,
			sortable: 'desc',
			render: (row: any) => {
				const cci =
					row.hourCciValue == null || row.hourCciValue === ''
						? NaN
						: Number(row.hourCciValue);
				const hit =
					(row.hourTrendDirection === '多头' && cci <= -100) ||
					(row.hourTrendDirection === '空头' && cci >= 100);
				return hit ? (
					<el-text type="warning" class="font-bold underline">
						{row.hourCciValue}
					</el-text>
				) : (
					row.hourCciValue
				);
			}
		},
		{
			label: t('交易建议'),
			prop: 'tradeAdvice',
			minWidth: 180,
			component: {
				name: 'cl-code-json',
				props: {
					popover: true
				}
			},
			sortable: 'desc'
		},
		{
			label: t('备注'),
			prop: 'remark',
			minWidth: 190,
			component: {
				name: 'cl-code-json',
				props: {
					popover: true
				}
			},
			sortable: 'desc'
		},
		{
			label: t('周趋势'),
			prop: 'weekTrendDirection',
			minWidth: 100,
			dict: longShortDict,
			sortable: 'desc'
		},
		{
			label: t('周状态'),
			prop: 'weekTrendState',
			minWidth: 100,
			dict: trendStateDict,
			sortable: 'desc'
		},
		{
			label: t('周KDJ'),
			prop: 'weekKdjSignal',
			minWidth: 100,
			dict: kdjSignalDict,
			sortable: 'desc'
		},
		{
			type: 'op',
			width: 130,
			buttons: [
				{
					label: t('复盘'),
					type: 'primary',
					onClick({ scope }) {
						Crud.value?.rowEdit(scope.row);
					}
				},
				{
					label: t('备注'),
					type: 'primary',
					onClick({ scope }) {
						onOpenRemark(scope.row);
					}
				}
			]
		}
	]
});

// 按钮后显示列表中最新的行情时间
const latestMarketTime = computed(() => {
	const list = (Table.value?.data || []) as any[];
	let latest = '';
	for (const item of list) {
		const t = item?.marketTime;
		if (typeof t === 'string' && t > latest) latest = t;
	}
	return latest;
});

// 品种设置面板组件
const TradeSettingsPanel = defineComponent({
	name: 'trade-settings-panel',
	props: {
		modelValue: { type: String, default: '' }
	},
	emits: ['update:modelValue'],
	setup(props, { emit }) {
		const settings = reactive<TradeSettings>(blankTradeSettings());

		// 从 JSON 字符串恢复
		function restore(json: string) {
			try {
				const parsed = json ? JSON.parse(json) : {};
				Object.assign(settings, normalizeTradeSettings(parsed));
			} catch {
				Object.assign(settings, blankTradeSettings());
			}
		}

		// 保存为 JSON 字符串
		function save() {
			emit('update:modelValue', JSON.stringify(settings));
		}

		// 监听外部 modelValue 变化（打开编辑时恢复数据）
		watch(
			() => props.modelValue,
			val => {
				if (val && val !== JSON.stringify(settings)) {
					restore(val);
				} else if (!val) {
					Object.assign(settings, blankTradeSettings());
				}
			},
			{ immediate: true }
		);

		// 监听内部变化，自动保存
		let skipWatch = false;
		watch(
			settings,
			() => {
				if (skipWatch) return;
				save();
			},
			{ deep: true }
		);

		const dir = computed(() => {
			if (settings.ema === 'up') return 'long';
			if (settings.ema === 'down') return 'short';
			return '';
		});

		const evalResult = computed(() => evaluate(settings));

		const levelClass = computed(() => {
			const lv = `lv-${evalResult.value.level}`;
			const d = dir.value ? ` dir-${dir.value}` : '';
			return lv + d;
		});

		return () => (
			<div class="trade-settings-panel">
				<div class="ts-steps">
					{/* 第1步 定方向 */}
					<div class="ts-step">
						<h3>
							<i>1</i>定方向
						</h3>
						{emaOptions.map(o => (
							<label class="ts-opt">
								<el-radio
									v-model={settings.ema}
									value={o.value}
									onChange={() => save()}
								/>
								<span>{o.label}</span>
							</label>
						))}
						<p class="ts-hint">
							主图看 MA20、MA60。价格站上 MA20，且 MA20 在 MA60
							上方，才算多头环境。空头反过来。
						</p>
					</div>

					{/* 第2步 等回调/反弹 */}
					<div class="ts-step">
						<h3>
							<i>2</i>
							{byDir(STEP2_TITLE, dir.value)}
						</h3>
						<label class="ts-opt">
							<el-checkbox v-model={settings.rsi50} />
							<span>{byDir(RSI50_TEXT, dir.value)}</span>
						</label>
						<p class="ts-hint">{byDir(STEP2_HINT, dir.value)}</p>
					</div>

					{/* 第3步 找机会入场 */}
					<div class="ts-step">
						<h3>
							<i>3</i>找机会入场
						</h3>
						{ENTRY_SIGNALS.map(s => (
							<label class="ts-opt">
								<el-checkbox v-model={settings.entry[s.key]} />
								<span>
									<b>{s.label}</b>{' '}
									<span class="ts-tick">{byDir(s.text, dir.value)}</span>
								</span>
							</label>
						))}
						<p class="ts-hint">
							五条都满足，入场时机才算成立；等 60分钟K线收盘确认，不盘中抢跑。
						</p>
					</div>
				</div>

				{/* 操作建议预览 */}
				<div class={`ts-advice ${levelClass.value}`}>
					<div class="ts-adv-head">
						<span class="ts-dot"></span>
						<span>{evalResult.value.label}</span>
						{dir.value && (
							<span class="ts-dir-tag">
								{dir.value === 'long' ? '做多 · 红' : '做空 · 绿'}
							</span>
						)}
					</div>
					<ul class="ts-adv-notes">
						{evalResult.value.notes.map((x, i) => (
							<li class={x[0] || ''} key={i}>
								{x[0] === 'ok'
									? '✔ '
									: x[0] === 'warn'
										? '⚠ '
										: x[0] === 'bad'
											? '✕ '
											: '· '}
								{x[1]}
							</li>
						))}
					</ul>
				</div>

				{/* 操作按钮 */}
				<div class="ts-actions">
					{evalResult.value.level === 'go' && (
						<el-button
							type="primary"
							size="small"
							onClick={() => {
								settings.pos = 1;
								settings.entryDate = dayjs().format('YYYY-MM-DD');
								save();
							}}
						>
							标记已入场
						</el-button>
					)}
					<el-button
						type="danger"
						size="small"
						onClick={() => {
							skipWatch = true;
							Object.assign(settings, blankTradeSettings());
							nextTick(() => {
								skipWatch = false;
								save();
							});
						}}
					>
						清空设置（复位）
					</el-button>
				</div>
			</div>
		);
	}
});

// cl-upsert
const Upsert = useUpsert({
	dialog: {
		width: '1000px'
	},

	onOpened(data) {
		// 标题与列表「主力合约」一致：品种名称(合约代码)，仅文字
		const name = data?.name || '';
		const code = data?.contractCode || '';
		if (name || code) {
			const title = name && code ? `${name}(${code})` : name || code;
			Upsert.value?.setConfig('dialog.title', title);
		}
	},

	items: [
		{
			prop: 'tradeSettings',
			label: t('品种设置'),
			component: {
				vm: TradeSettingsPanel
			}
		},
		{
			prop: 'status',
			label: t('状态'),
			value: 1,
			component: {
				name: 'el-radio-group',
				options: [
					{
						label: t('启用'),
						value: 1
					},
					{
						label: t('禁用'),
						value: 0
					}
				]
			}
		}
	],

	// 编辑时：直接传给表单，TradeSettingsPanel 会通过 modelValue 恢复
	onInfo(data, { done }) {
		done(data);
	},

	// 保存时：从 tradeSettings JSON 生成交易建议存入 tradeAdvice（备注由独立弹窗维护）
	onSubmit(data, { next }) {
		let advice = '';
		if (data.tradeSettings) {
			try {
				const settings = JSON.parse(data.tradeSettings);
				if (settings && settings.ema) {
					advice = formatAdvice(settings as TradeSettings);
				}
			} catch {
				// ignore
			}
		}
		data.tradeAdvice = advice;

		next(data);
	}
});

// 独立备注编辑弹窗（只更新 remark 字段，避免与 cl-upsert 冲突）
const remarkVisible = ref(false);
const remarkSaving = ref(false);
const remarkId = ref<any>('');
const remarkText = ref('');
const remarkTitle = ref('编辑备注');

function onOpenRemark(row: any) {
	remarkId.value = row.id;
	remarkText.value = row.remark || '';
	const name = row.name || '';
	const code = row.contractCode || '';
	const title = name && code ? `${name}(${code})` : name || code;
	remarkTitle.value = title ? `编辑备注：${title}` : '编辑备注';
	remarkVisible.value = true;
}

async function onRemarkSubmit() {
	if (remarkSaving.value) return;
	remarkSaving.value = true;
	try {
		await service.tianqin.data.update({
			id: remarkId.value,
			remark: remarkText.value || ''
		});
		remarkVisible.value = false;
		Crud.value?.refresh();
	} finally {
		remarkSaving.value = false;
	}
}

// 关注/取消关注（乐观更新，失败回滚）
const followPending = new Set<any>();

async function onToggleFollow(row: any) {
	if (followPending.has(row.id)) return;
	followPending.add(row.id);
	const prev = row.isFollow ? 1 : 0;
	const next = prev ? 0 : 1;
	row.isFollow = next;
	try {
		await service.tianqin.data.update({ id: row.id, isFollow: next });
		if (isFollow.value !== '') {
			Crud.value?.refresh();
		}
	} catch {
		row.isFollow = prev;
	} finally {
		followPending.delete(row.id);
	}
}
</script>
<style lang="css">
/* 主力合约后的关注图标：固定到列右侧同一位置，未关注仅行悬停显示，已关注常亮 */
.data-table .follow-cell {
	display: flex;
	align-items: center;
	width: 100%;
	gap: 6px;
}

.data-table .follow-name {
	display: flex;
	align-items: center;
	gap: 2px;
	flex: 1;
	min-width: 0;
	white-space: nowrap;
	overflow: hidden;
}

.data-table .follow-btn {
	flex: 0 0 21px;
	width: 21px;
	height: 21px;
	margin: 0;
	padding: 0;
	border: 0;
	background: transparent;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	cursor: pointer;
	color: var(--el-text-color-placeholder);
	opacity: 0;
	visibility: hidden;
	transition:
		transform 0.15s ease,
		color 0.15s ease;
}

.data-table .follow-btn svg {
	display: block;
}

.data-table .follow-btn.is-followed {
	color: #ff9800;
}

.data-table .follow-btn:hover {
	transform: scale(1.15);
}

.data-table .follow-btn.is-followed:hover {
	color: #f57c00;
}

.data-table .el-table__body tr:hover .follow-btn,
.data-table .el-table__body tr.hover-row .follow-btn,
.data-table .follow-btn.is-followed {
	opacity: 1;
	visibility: visible;
}

.data-table .cl-table__op {
	display: flex;
	align-items: center;
	gap: 4px;
	white-space: nowrap;
}

.data-table .cl-table__op .el-button {
	white-space: nowrap;
	flex-shrink: 0;
}

.data-table .cl-table__op .el-button + .el-button {
	margin-left: 0;
}

.data-table .cl-table__op .el-button.is-text {
	--el-button-size: 24px;
	height: var(--el-button-size);
	padding: 5px 11px;
	font-size: 12px;
	border-radius: calc(var(--el-border-radius-base) - 1px);
}

/* 品种设置面板 */
.trade-settings-panel {
	border: 1px solid var(--el-border-color);
	border-radius: 12px;
	overflow: hidden;
}

.ts-steps {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(246px, 1fr));
	gap: 0;
}

.ts-step {
	padding: 14px 16px;
	border-right: 1px solid var(--el-border-color);
	border-bottom: 1px solid var(--el-border-color);
}

.ts-step:last-child {
	border-right: 0;
}

.ts-step h3 {
	font-size: 12.5px;
	font-weight: 600;
	margin: 0 0 0;
	display: flex;
	align-items: center;
	gap: 7px;
}

.ts-step h3 i {
	font-style: normal;
	width: 18px;
	height: 18px;
	border-radius: 6px;
	background: var(--el-fill-color-light);
	border: 1px solid var(--el-border-color);
	display: inline-flex;
	align-items: center;
	justify-content: center;
	font-size: 11px;
	color: var(--el-text-color-secondary);
	flex: 0 0 auto;
}

.ts-opt {
	display: flex;
	align-items: flex-start;
	gap: 8px;
	padding: 0 0;
	font-size: 13px;
	cursor: pointer;
}

.ts-opt .el-checkbox {
	margin-right: 0;
}

.ts-opt .el-radio {
	margin-right: 0;
}

.ts-opt span {
	color: var(--el-text-color-primary);
}

.ts-opt .ts-tick {
	color: var(--el-text-color-secondary);
	font-size: 11.5px;
}

.ts-field {
	display: flex;
	align-items: center;
	gap: 8px;
	margin: 6px 0;
	font-size: 13px;
}

.ts-field label {
	color: var(--el-text-color-secondary);
	flex: 0 0 auto;
}

.ts-field .el-input {
	flex: 1;
	min-width: 0;
}

.ts-hint {
	color: var(--el-text-color-placeholder);
	font-size: 11.5px;
	margin: 6px 0 0;
	line-height: 1.5;
}

.ts-sub-label {
	font-size: 12px;
	color: var(--el-text-color-placeholder);
	margin-bottom: 4px;
}

/* 操作建议 */
.ts-advice {
	padding: 14px 16px 16px;
	background: var(--el-fill-color-lighter);
	border-top: 1px solid var(--el-border-color);
}

.ts-adv-head {
	display: flex;
	align-items: center;
	gap: 10px;
	font-size: 14px;
	font-weight: 600;
	margin-bottom: 10px;
}

.ts-adv-head .ts-dot {
	width: 9px;
	height: 9px;
	border-radius: 50%;
	flex: 0 0 auto;
	background: #8a94a3;
}

/* 圆点：做多红、做空绿 */
.ts-advice.dir-long .ts-dot {
	background: #d92c2c;
}
.ts-advice.dir-short .ts-dot {
	background: #159a5b;
}

.lv-idle {
	background: #eceef1;
	color: #5c6673;
}
.lv-wait {
	background: #fdf3e0;
	color: #8a5a00;
}
.lv-ready {
	background: #e8effc;
	color: #1f4fa0;
}
.lv-go {
	background: #e6f6ee;
	color: #0f6b3f;
}
.lv-hold {
	background: #e9e6fb;
	color: #4a3fa5;
}
.lv-stop {
	background: #f2f3f5;
	color: #5c6673;
}

.ts-dir-tag {
	font-size: 11.5px;
	font-weight: 500;
	padding: 0 10px;
	border-radius: 999px;
}

/* 方向标签：做多红、做空绿 */
.dir-long .ts-dir-tag {
	background: rgba(240, 86, 91, 0.12);
	color: #f0565b;
}

.dir-short .ts-dir-tag {
	background: rgba(60, 191, 126, 0.14);
	color: #3cbf7e;
}

.ts-adv-notes {
	margin: 0;
	padding: 0;
	list-style: none;
	font-size: 12.5px;
}

.ts-adv-notes li {
	padding: 0 0;
	color: var(--el-text-color-secondary);
}

.ts-adv-notes li.ok {
	color: var(--el-color-success);
}

.ts-adv-notes li.warn {
	color: var(--el-color-warning);
}

.ts-adv-notes li.bad {
	color: var(--el-color-danger);
}

.ts-adv-actions {
	margin-top: 12px;
	display: flex;
	gap: 8px;
	justify-content: flex-end;
}

.ts-actions {
	display: flex;
	justify-content: flex-end;
	padding: 0 16px 14px;
}
</style>
