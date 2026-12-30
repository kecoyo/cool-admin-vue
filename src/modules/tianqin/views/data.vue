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
			<cl-filter :label="$t('关注')">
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

	<!-- 复盘弹窗：编辑品种设置、生成交易建议，避免与 cl-upsert 冲突 -->
	<el-dialog
		v-model="reviewVisible"
		:title="reviewTitle"
		class="review-dialog"
		width="1000px"
		:close-on-click-modal="false"
		destroy-on-close
	>
		<trade-settings-panel v-model="reviewSettings" />
		<template #footer>
			<div class="review-footer">
				<el-button type="danger" plain @click="reviewSettings = ''">
					清空设置（复位）
				</el-button>
				<div class="review-footer-right">
					<el-button @click="reviewVisible = false">{{ $t('取消') }}</el-button>
					<el-button type="primary" :loading="reviewSaving" @click="onReviewSubmit">
						{{ $t('确定') }}
					</el-button>
				</div>
			</div>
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
						onOpenReview(scope.row);
					}
				},
				{
					label: t('编辑'),
					type: 'primary',
					onClick({ scope }) {
						Crud.value?.rowEdit(scope.row);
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
		watch(settings, () => save(), { deep: true });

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

					{/* 入场标记：仅在入场条件成立时显示 */}
					{evalResult.value.level === 'go' && (
						<div class="ts-actions">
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
						</div>
					)}
				</div>
			</div>
		);
	}
});

// cl-upsert：默认编辑弹窗，维护备注与状态
const Upsert = useUpsert({
	dialog: {
		width: '600px'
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
			prop: 'remark',
			label: t('备注'),
			component: {
				name: 'el-input',
				props: {
					type: 'textarea',
					rows: 5,
					placeholder: '备注：今天为什么这么判 / 执行情况 / 持仓量（OI）变化…'
				}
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
	]
});

// 复盘弹窗：编辑品种设置并从 tradeSettings 生成交易建议
const reviewVisible = ref(false);
const reviewSaving = ref(false);
const reviewId = ref<any>('');
const reviewSettings = ref('');
const reviewTitle = ref('复盘');

function onOpenReview(row: any) {
	reviewId.value = row.id;
	reviewSettings.value = row.tradeSettings || '';
	const name = row.name || '';
	const code = row.contractCode || '';
	const title = name && code ? `${name}(${code})` : name || code;
	reviewTitle.value = title ? `复盘：${title}` : '复盘';
	reviewVisible.value = true;
}

async function onReviewSubmit() {
	if (reviewSaving.value) return;
	reviewSaving.value = true;
	try {
		let advice = '';
		if (reviewSettings.value) {
			try {
				const settings = JSON.parse(reviewSettings.value);
				if (settings && settings.ema) {
					advice = formatAdvice(settings as TradeSettings);
				}
			} catch {
				// ignore
			}
		}
		await service.tianqin.data.update({
			id: reviewId.value,
			tradeSettings: reviewSettings.value,
			tradeAdvice: advice
		});
		reviewVisible.value = false;
		Crud.value?.refresh();
	} finally {
		reviewSaving.value = false;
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

/* 复盘弹窗 */
.review-dialog .el-dialog__header {
	padding: 18px 22px 14px;
	border-bottom: 1px solid var(--el-border-color-lighter);
}

.review-dialog .el-dialog__title {
	font-size: 16px;
	font-weight: 600;
}

.review-dialog .el-dialog__body {
	padding: 18px 22px 6px;
}

.review-dialog .el-dialog__footer {
	padding: 12px 22px 18px;
	border-top: 1px solid var(--el-border-color-lighter);
}

.review-footer {
	display: flex;
	align-items: center;
	justify-content: space-between;
}

.review-footer-right {
	display: flex;
	gap: 8px;
}

/* 品种设置面板 */
.ts-steps {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 12px;
}

@media (max-width: 900px) {
	.ts-steps {
		grid-template-columns: 1fr;
	}
}

.ts-step {
	display: flex;
	flex-direction: column;
	padding: 14px 16px 12px;
	border: 1px solid var(--el-border-color-lighter);
	border-radius: 10px;
	background: var(--el-fill-color-blank);
}

.ts-step h3 {
	font-size: 13px;
	font-weight: 600;
	margin: 0 0 8px;
	padding-bottom: 10px;
	border-bottom: 1px solid var(--el-border-color-lighter);
	display: flex;
	align-items: center;
	gap: 8px;
	color: var(--el-text-color-primary);
}

.ts-step h3 i {
	font-style: normal;
	width: 20px;
	height: 20px;
	border-radius: 6px;
	background: var(--el-color-primary-light-9);
	border: 1px solid var(--el-color-primary-light-7);
	display: inline-flex;
	align-items: center;
	justify-content: center;
	font-size: 11px;
	font-weight: 600;
	color: var(--el-color-primary);
	flex: 0 0 auto;
}

.ts-opt {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 7px 8px;
	margin: 2px -8px;
	border-radius: 6px;
	font-size: 13px;
	cursor: pointer;
	transition: background 0.15s ease;
}

.ts-opt:hover {
	background: var(--el-fill-color-light);
}

.ts-opt:has(.is-checked) {
	background: var(--el-color-primary-light-9);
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

.ts-opt:has(.is-checked) > span {
	color: var(--el-color-primary);
	font-weight: 500;
}

.ts-opt .ts-tick,
.ts-opt:has(.is-checked) > span .ts-tick {
	color: var(--el-text-color-secondary);
	font-size: 11.5px;
	font-weight: 400;
}

.ts-hint {
	color: var(--el-text-color-placeholder);
	font-size: 11.5px;
	line-height: 1.6;
	margin: auto 0 0;
	padding-top: 12px;
}

/* 操作建议 */
.ts-advice {
	margin-top: 12px;
	padding: 14px 18px;
	border: 1px solid var(--el-border-color-lighter);
	border-left: 3px solid var(--el-color-info);
	border-radius: 10px;
	background: var(--el-fill-color-lighter);
}

.ts-advice.lv-wait {
	border-left-color: #e6a23c;
}
.ts-advice.lv-ready {
	border-left-color: #409eff;
}
.ts-advice.lv-go {
	border-left-color: #67c23a;
}
.ts-advice.lv-hold {
	border-left-color: #8b7cf6;
}
.ts-advice.lv-stop {
	border-left-color: #909399;
}

.ts-adv-head {
	display: flex;
	align-items: center;
	gap: 10px;
	font-size: 14px;
	font-weight: 600;
	margin-bottom: 8px;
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
	padding: 3px 0;
	line-height: 1.6;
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

.ts-actions {
	display: flex;
	justify-content: flex-end;
	padding: 10px 0 0;
}
</style>
