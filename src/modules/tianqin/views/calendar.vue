<template>
	<div class="cal-app">
		<!-- 主体 -->
		<div class="cal-body">
			<!-- 侧边栏 -->
			<aside class="cal-sidebar">
				<!-- 迷你日历 -->
				<div class="cal-card cal-mini-card">
					<div class="cal-mini-head">
						<el-button text @click="stepMonth(-1)">‹</el-button>
						<span>{{ miniTitle }}</span>
						<el-button text @click="stepMonth(1)">›</el-button>
					</div>
					<div class="cal-mini-week">
						<span v-for="w in miniWeekLabels" :key="w">{{ w }}</span>
					</div>
					<div class="cal-mini-grid">
						<div
							v-for="cell in miniCells"
							:key="cell.date"
							class="cal-mini-cell"
							:class="{
								out: cell.out,
								today: cell.isToday,
								sel: cell.date === state.selected
							}"
							@click="selectDate(cell.date)"
						>
							{{ cell.day }}
							<span
								v-if="cell.hasEvents"
								class="cal-mini-dot"
								:style="{ '--c': cell.dotColor }"
							></span>
						</div>
					</div>
				</div>

				<!-- 视图筛选 -->
				<div class="cal-side-section">
					<div class="cal-side-title">{{ t('视图筛选') }}</div>
					<div class="cal-filter-list">
						<button
							v-for="f in filterOptions"
							:key="f.value"
							class="cal-f-item"
							:class="{ on: state.filter === f.value }"
							@click="state.filter = f.value as 'all' | 'today' | 'week' | 'done'"
						>
							<span class="cal-fi">{{ f.icon }}</span>
							{{ f.label }}
							<span class="cal-cnt">{{ filterCount(f.value) }}</span>
						</button>
					</div>
				</div>

				<!-- 分类清单 -->
				<div class="cal-side-section">
					<div class="cal-side-title">
						{{ t('我的清单') }}
					</div>
					<div class="cal-cat-list">
						<button
							class="cal-c-item"
							:class="{ on: state.cat === 'all' }"
							@click="state.cat = 'all'"
						>
							<span class="cal-c-dot" style="background: #b9bfd0"></span>
							{{ t('全部清单') }}
							<span class="cal-cnt">{{ allEvents.length }}</span>
						</button>
						<button
							v-for="(c, key) in CATS"
							:key="key"
							class="cal-c-item"
							:class="{ on: state.cat === key }"
							@click="state.cat = key"
						>
							<span class="cal-c-dot" :style="{ background: c.color }"></span>
							{{ c.name }}
							<span class="cal-cnt">{{ catCount(key) }}</span>
						</button>
					</div>
				</div>
			</aside>

			<!-- 中间主区域 -->
			<main class="cal-main">
				<div class="cal-main-head">
					<div>
						<h1>{{ mainTitle }}</h1>
						<p>{{ mainSub }}</p>
					</div>
					<div class="cal-view-tabs">
						<button
							v-for="v in viewOptions"
							:key="v.value"
							:class="{ on: state.view === v.value }"
							@click="setView(v.value as 'month' | 'week' | 'agenda')"
						>
							{{ v.label }}
						</button>
					</div>
				</div>

				<!-- 月视图 / 周视图 -->
				<template v-if="state.view !== 'agenda'">
					<div class="cal-weekdays">
						<span v-for="w in weekLabels" :key="w">{{ w }}</span>
					</div>
					<div class="cal-grid" :class="{ 'week-view': state.view === 'week' }">
						<div
							v-for="cell in gridCells"
							:key="cell.date"
							class="cal-cell"
							:data-date="cell.date"
							:class="{
								out: cell.out,
								today: cell.isToday,
								sel: cell.date === state.selected
							}"
							@click="selectDate(cell.date)"
							@dblclick="openModal(null, cell.date)"
						>
							<div class="cal-cell-head">
								<span class="cal-dnum">{{ cell.num }}</span>
								<span v-if="cell.isToday" class="cal-today-tag">{{
									t('今天')
								}}</span>
								<button
									class="cal-cell-add"
									@click.stop="openModal(null, cell.date)"
								>
									＋
								</button>
							</div>
							<div class="cal-cell-events">
								<div
									v-for="e in cell.events.slice(0, cell.maxShow)"
									:key="e.id"
									class="cal-chip"
									:class="{ done: e.done, 'prio-high': e.priority === 'high' }"
									:style="{
										'--c': catColor(e.category),
										'--s': catSoft(e.category)
									}"
									:draggable="true"
									@dragstart="onDragStart($event, e.id)"
									@click.stop="openModal(e.id)"
								>
									<span class="cal-chip-dot"></span>
									<span v-if="!e.allDay && e.startTime" class="cal-chip-time">{{
										e.startTime
									}}</span>
									<span class="cal-chip-title">{{ e.title }}</span>
								</div>
								<div
									v-if="cell.events.length > cell.maxShow"
									class="cal-more"
									@click.stop="selectDate(cell.date)"
								>
									{{ t('还有') }} {{ cell.events.length - cell.maxShow }}
									{{ t('项') }}
								</div>
							</div>
						</div>
					</div>
				</template>

				<!-- 清单视图 -->
				<template v-else>
					<div class="cal-agenda">
						<template v-if="agendaGroups.length">
							<div v-for="g in agendaGroups" :key="g.date" class="cal-agenda-group">
								<div class="cal-agenda-date" :class="{ 'is-today': g.isToday }">
									<b>{{ g.day }}</b>
									<span>{{ g.weekday }} · {{ g.month }}{{ t('月') }}</span>
								</div>
								<div class="cal-agenda-items">
									<div
										v-for="e in g.events"
										:key="e.id"
										class="cal-agenda-item"
										:style="{ '--c': catColor(e.category) }"
										@click="openModal(e.id)"
									>
										<span class="cal-agenda-bar"></span>
										<div class="cal-agenda-txt">
											<div class="cal-agenda-t1" :class="{ done: e.done }">
												{{ e.title }}
											</div>
											<div class="cal-agenda-t2">
												{{ timeText(e) }} · {{ catName(e.category) }}
												<template v-if="e.remark">
													· {{ e.remark.slice(0, 28) }}</template
												>
											</div>
										</div>
									</div>
								</div>
							</div>
						</template>
						<div v-else class="cal-empty">
							<div class="cal-empty-circle"><i></i></div>
							<div>
								{{ t('本月暂无符合条件的待办') }}<br />{{
									t('换个筛选条件，或新建一条试试')
								}}
							</div>
						</div>
					</div>
				</template>
			</main>

			<!-- 右侧详情面板 -->
			<aside class="cal-detail">
				<div class="cal-detail-head">
					<div class="cal-detail-date">{{ detailDateText }}</div>
					<div class="cal-detail-week">{{ detailWeekText }}</div>
					<div class="cal-detail-progress">
						<div class="cal-detail-bar">
							<i :style="{ width: detailProgress + '%' }"></i>
						</div>
						<span>{{ detailDone }} / {{ detailTotal }} {{ t('已完成') }}</span>
					</div>
				</div>

				<div class="cal-quick-add">
					<el-input
						v-model="quickInput"
						:placeholder="t('添加待办，回车保存')"
						maxlength="80"
						@keydown.enter="addQuick"
					/>
					<el-select v-model="quickCat" class="cal-quick-cat">
						<el-option
							v-for="(c, key) in CATS"
							:key="key"
							:label="c.name"
							:value="key"
						/>
					</el-select>
					<el-button type="primary" @click="addQuick">＋</el-button>
				</div>

				<div class="cal-detail-list">
					<template v-if="detailEvents.length">
						<div
							v-for="e in detailEvents"
							:key="e.id"
							class="cal-todo"
							:class="{ done: e.done }"
						>
							<button class="cal-check" @click="toggleDone(e)">
								<span v-if="e.done">✓</span>
							</button>
							<div class="cal-todo-main" @click="openModal(e.id)">
								<div class="cal-todo-title">{{ e.title }}</div>
								<div class="cal-todo-meta">
									<span
										class="cal-tag"
										:style="{
											background: catSoft(e.category),
											color: catColor(e.category)
										}"
									>
										{{ catName(e.category) }}
									</span>
									<span>{{ timeText(e) }}</span>
									<span
										class="cal-prio"
										:style="{ '--pc': prioColor(e.priority) }"
									>
										{{ prioName(e.priority) }}
									</span>
								</div>
								<div v-if="e.remark" class="cal-todo-note">{{ e.remark }}</div>
							</div>
							<button class="cal-todo-del" @click="delEvent(e)">×</button>
						</div>
					</template>
					<div v-else class="cal-empty">
						<div class="cal-empty-circle"><i></i></div>
						<div>
							{{ t('这一天还没有待办') }}<br />{{ t('在上方输入框回车即可添加') }}
						</div>
					</div>
				</div>

				<div class="cal-detail-foot">
					{{ t('双击日历空白处可快速新建 · 拖拽待办可改期') }}
				</div>
			</aside>
		</div>

		<!-- 新建/编辑弹框 -->
		<el-dialog
			v-model="modalVisible"
			:title="editingId ? t('编辑待办') : t('新建待办')"
			width="480px"
			:close-on-click-modal="false"
			@closed="onModalClosed"
		>
			<el-form :model="formData" label-position="top" class="cal-form">
				<el-form-item :label="t('标题')">
					<el-input
						v-model="formData.title"
						maxlength="80"
						:placeholder="t('要做什么？')"
					/>
				</el-form-item>
				<el-row :gutter="12">
					<el-col :span="12">
						<el-form-item :label="t('开始日期')">
							<el-date-picker
								v-model="formData.startDate"
								type="date"
								value-format="YYYY-MM-DD"
								style="width: 100%"
							/>
						</el-form-item>
					</el-col>
					<el-col :span="12">
						<el-form-item :label="t('结束日期')">
							<el-date-picker
								v-model="formData.endDate"
								type="date"
								value-format="YYYY-MM-DD"
								style="width: 100%"
							/>
						</el-form-item>
					</el-col>
				</el-row>
				<el-row :gutter="12">
					<el-col :span="12">
						<el-form-item :label="t('分类')">
							<el-select v-model="formData.category" style="width: 100%">
								<el-option
									v-for="(c, key) in CATS"
									:key="key"
									:label="c.name"
									:value="key"
								/>
							</el-select>
						</el-form-item>
					</el-col>
					<el-col :span="12">
						<el-form-item :label="t('优先级')">
							<el-select v-model="formData.priority" style="width: 100%">
								<el-option label="高" value="high" />
								<el-option label="中" value="mid" />
								<el-option label="低" value="low" />
							</el-select>
						</el-form-item>
					</el-col>
				</el-row>
				<el-row :gutter="12">
					<el-col :span="12">
						<el-form-item :label="t('开始时间')">
							<el-time-picker
								v-model="formData.startTime"
								value-format="HH:mm"
								format="HH:mm"
								:disabled="formData.allDay"
								style="width: 100%"
							/>
						</el-form-item>
					</el-col>
					<el-col :span="12">
						<el-form-item :label="t('结束时间')">
							<el-time-picker
								v-model="formData.endTime"
								value-format="HH:mm"
								format="HH:mm"
								:disabled="formData.allDay"
								style="width: 100%"
							/>
						</el-form-item>
					</el-col>
				</el-row>
				<el-row :gutter="12">
					<el-col :span="12">
						<el-form-item>
							<el-checkbox v-model="formData.allDay">{{
								t('全天 / 不限时间')
							}}</el-checkbox>
						</el-form-item>
					</el-col>
				</el-row>
				<el-form-item :label="t('备注')">
					<el-input
						v-model="formData.remark"
						type="textarea"
						:rows="3"
						:placeholder="t('补充说明可写在这儿')"
					/>
				</el-form-item>
			</el-form>
			<template #footer>
				<el-button v-if="editingId" type="danger" @click="delEventById(editingId)">
					{{ t('删除') }}
				</el-button>
				<span style="flex: 1"></span>
				<el-button @click="modalVisible = false">{{ t('取消') }}</el-button>
				<el-button type="primary" @click="saveTodo">{{ t('保存') }}</el-button>
			</template>
		</el-dialog>
	</div>
</template>

<script lang="ts" setup>
defineOptions({
	name: 'tianqin-calendar'
});

import { ref, reactive, computed, onMounted } from 'vue';
import { useCool } from '/@/cool';
import { useI18n } from 'vue-i18n';
import { ElMessage, ElMessageBox } from 'element-plus';
import dayjs from 'dayjs';

const { service } = useCool();
const { t } = useI18n();
const calendarService = (service.tianqin as any).calendar;

// ---- 常量 ----
const CATS: Record<string, { name: string; color: string; soft: string }> = {
	work: { name: '工作', color: '#4c6fff', soft: '#eef1ff' },
	life: { name: '生活', color: '#f59e0b', soft: '#fff5e6' },
	study: { name: '学习', color: '#10b981', soft: '#e7f8f1' },
	other: { name: '其他', color: '#a855f7', soft: '#f5edff' }
};
const PRIOS: Record<string, { name: string; color: string }> = {
	high: { name: '高优先级', color: '#ef4444' },
	mid: { name: '中优先级', color: '#f59e0b' },
	low: { name: '低优先级', color: '#94a3b8' }
};
const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const weekLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const miniWeekLabels = ['一', '二', '三', '四', '五', '六', '日'];

const viewOptions = [
	{ label: '月', value: 'month' },
	{ label: '周', value: 'week' },
	{ label: '清单', value: 'agenda' }
];
const filterOptions = [
	{ icon: '≡', label: '全部', value: 'all' },
	{ icon: '◉', label: '今天', value: 'today' },
	{ icon: '▤', label: '本周', value: 'week' },
	{ icon: '✓', label: '已完成', value: 'done' }
];

// ---- 类型 ----
interface TodoItem {
	id: number;
	title: string;
	startDate: string; // YYYY-MM-DD
	endDate: string; // YYYY-MM-DD
	startTime: string; // HH:mm
	endTime: string; // HH:mm
	allDay: number; // 0/1
	category: string; // work/life/study/other
	priority: string; // high/mid/low
	done: number; // 0/1
	remark: string;
	createTime?: string;
	updateTime?: string;
}

// ---- 状态 ----
const todayStr = dayjs().format('YYYY-MM-DD');
const state = reactive({
	view: 'month' as 'month' | 'week' | 'agenda',
	anchor: dayjs().date(1),
	selected: todayStr,
	filter: 'all' as 'all' | 'today' | 'week' | 'done',
	cat: 'all'
});
const searchText = ref('');
const allEvents = ref<TodoItem[]>([]);
const loading = ref(false);

// 弹框
const modalVisible = ref(false);
const editingId = ref<number | null>(null);
const formData = reactive({
	title: '',
	startDate: todayStr,
	endDate: todayStr,
	category: 'work',
	priority: 'mid',
	startTime: '',
	endTime: '',
	allDay: true,
	remark: ''
});

// 快速添加
const quickInput = ref('');
const quickCat = ref('work');

// 拖拽
let dragId: number | null = null;

// ---- 工具函数 ----
function catColor(c: string) {
	return CATS[c]?.color || CATS.other.color;
}
function catSoft(c: string) {
	return CATS[c]?.soft || CATS.other.soft;
}
function catName(c: string) {
	return CATS[c]?.name || '其他';
}
function prioColor(p: string) {
	return PRIOS[p]?.color || PRIOS.mid.color;
}
function prioName(p: string) {
	return PRIOS[p]?.name || '中优先级';
}
function timeText(e: TodoItem) {
	if (e.allDay) return '全天';
	return (e.startTime || '待定时间') + (e.endTime ? '–' + e.endTime : '');
}
function mondayOf(d: dayjs.Dayjs) {
	const day = d.day(); // 0=周日
	const offset = day === 0 ? -6 : -(day - 1);
	return d.add(offset, 'day');
}
function isInThisWeek(dateStr: string) {
	const m = mondayOf(dayjs());
	return dateStr >= m.format('YYYY-MM-DD') && dateStr <= m.add(6, 'day').format('YYYY-MM-DD');
}

// ---- 筛选 ----
function visible(e: TodoItem) {
	if (state.cat !== 'all' && e.category !== state.cat) return false;
	if (state.filter === 'today' && e.startDate !== todayStr) return false;
	if (state.filter === 'week' && !isInThisWeek(e.startDate)) return false;
	if (state.filter === 'done' && !e.done) return false;
	if (searchText.value) {
		const q = searchText.value.toLowerCase();
		if ((e.title + ' ' + (e.remark || '')).toLowerCase().indexOf(q) < 0) return false;
	}
	return true;
}

function eventsOnDate(ds: string) {
	return allEvents.value
		.filter(e => e.startDate === ds && visible(e))
		.sort((a, b) => {
			if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
			return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');
		});
}

// ---- 统计 ----
function filterCount(f: string) {
	return allEvents.value.filter(e => {
		let ok = state.cat === 'all' || e.category === state.cat;
		ok =
			ok &&
			(f === 'all' ||
				(f === 'today' && e.startDate === todayStr) ||
				(f === 'week' && isInThisWeek(e.startDate)) ||
				(f === 'done' && !!e.done));
		ok =
			ok &&
			(!searchText.value ||
				(e.title + ' ' + (e.remark || ''))
					.toLowerCase()
					.indexOf(searchText.value.toLowerCase()) >= 0);
		return ok;
	}).length;
}

function catCount(key: string) {
	return allEvents.value.filter(e => e.category === key).length;
}

// ---- 迷你日历 ----
const miniTitle = computed(() => state.anchor.format('YYYY年M月'));
const miniCells = computed(() => {
	const start = mondayOf(state.anchor);
	const cells: any[] = [];
	for (let i = 0; i < 42; i++) {
		const d = start.add(i, 'day');
		const ds = d.format('YYYY-MM-DD');
		const evs = allEvents.value.filter(e => e.startDate === ds);
		cells.push({
			day: d.date(),
			date: ds,
			out: d.month() !== state.anchor.month(),
			isToday: ds === todayStr,
			hasEvents: evs.length > 0,
			dotColor: evs.length ? catColor(evs[0].category) : ''
		});
	}
	return cells;
});

// ---- 主网格 ----
const gridCells = computed(() => {
	const cells: any[] = [];
	let start: dayjs.Dayjs;
	let count: number;
	if (state.view === 'week') {
		start = mondayOf(state.anchor);
		count = 7;
	} else {
		start = mondayOf(state.anchor);
		count = 42;
	}
	const maxShow = state.view === 'week' ? 12 : 3;
	for (let i = 0; i < count; i++) {
		const d = start.add(i, 'day');
		const ds = d.format('YYYY-MM-DD');
		const evs = eventsOnDate(ds);
		cells.push({
			date: ds,
			num: d.date() === 1 ? `${d.month() + 1}月1日` : d.date(),
			out: state.view === 'month' && d.month() !== state.anchor.month(),
			isToday: ds === todayStr,
			events: evs,
			maxShow
		});
	}
	return cells;
});

// ---- 清单视图 ----
const agendaGroups = computed(() => {
	const prefix = state.anchor.format('YYYY-MM');
	const list = allEvents.value.filter(e => e.startDate.startsWith(prefix) && visible(e));
	const groups: Record<string, TodoItem[]> = {};
	list.forEach(e => {
		(groups[e.startDate] = groups[e.startDate] || []).push(e);
	});
	return Object.keys(groups)
		.sort()
		.map(ds => {
			const d = dayjs(ds);
			return {
				date: ds,
				day: d.date(),
				weekday: WD[d.day()],
				month: d.month() + 1,
				isToday: ds === todayStr,
				events: groups[ds].sort((a, b) => {
					if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
					return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');
				})
			};
		});
});

// ---- 主区域标题 ----
const mainTitle = computed(() => {
	const y = state.anchor.year();
	const m = state.anchor.month() + 1;
	if (state.view === 'month') return `${y}年 ${m}月`;
	if (state.view === 'week') {
		const s = mondayOf(state.anchor);
		const e = s.add(6, 'day');
		return `${s.month() + 1}月${s.date()}日 — ${e.month() + 1}月${e.date()}日`;
	}
	return `${y}年 ${m}月 · 清单`;
});
const mainSub = computed(() => {
	if (state.view === 'month') {
		const n = gridCells.value.filter(c => !c.out).reduce((s, c) => s + c.events.length, 0);
		return `${t('点击日期查看当天安排')} · ${t('共')} ${n} ${t('项待办')}`;
	}
	if (state.view === 'week') {
		const n = gridCells.value.reduce((s, c) => s + c.events.length, 0);
		return `${t('本周共')} ${n} ${t('项安排')}`;
	}
	return t('按日期顺序查看整月待办');
});

// ---- 本月完成率 ----
const monthTotal = computed(() => {
	const prefix = state.anchor.format('YYYY-MM');
	return allEvents.value.filter(e => e.startDate.startsWith(prefix)).length;
});
const monthDone = computed(() => {
	const prefix = state.anchor.format('YYYY-MM');
	return allEvents.value.filter(e => e.startDate.startsWith(prefix) && e.done).length;
});
const monthProgress = computed(() => {
	return monthTotal.value ? Math.round((monthDone.value / monthTotal.value) * 100) : 0;
});

// ---- 详情面板 ----
const detailDateText = computed(() => {
	const d = dayjs(state.selected);
	return `${d.month() + 1}月${d.date()}日`;
});
const detailWeekText = computed(() => {
	const d = dayjs(state.selected);
	return `${d.year()}年 · ${WD[d.day()]}${state.selected === todayStr ? ' · 今天' : ''}`;
});
const detailEvents = computed(() => eventsOnDate(state.selected));
const detailTotal = computed(() => allEvents.value.filter(e => e.startDate === state.selected).length);
const detailDone = computed(
	() => allEvents.value.filter(e => e.startDate === state.selected && e.done).length
);
const detailProgress = computed(() => {
	return detailTotal.value ? Math.round((detailDone.value / detailTotal.value) * 100) : 0;
});

// ---- 操作 ----
function selectDate(ds: string) {
	state.selected = ds;
	const d = dayjs(ds);
	if (
		state.view === 'month' &&
		(d.month() !== state.anchor.month() || d.year() !== state.anchor.year())
	) {
		state.anchor = d.date(1);
	}
	if (state.view === 'week') state.anchor = d;
}

function stepMonth(dir: number) {
	if (state.view === 'week') {
		state.anchor = state.anchor.add(dir * 7, 'day');
	} else {
		state.anchor = state.anchor.add(dir, 'month');
	}
}

function setView(v: 'month' | 'week' | 'agenda') {
	state.view = v;
	const d = dayjs(state.selected);
	state.anchor = v === 'week' ? d : d.date(1);
}

// ---- 弹框 ----
function openModal(id: number | null, date?: string) {
	editingId.value = id;
	const e = id ? allEvents.value.find(x => x.id === id) : null;
	if (e) {
		formData.title = e.title;
		formData.startDate = e.startDate;
		formData.endDate = e.endDate || e.startDate;
		formData.category = e.category;
		formData.priority = e.priority;
		formData.startTime = e.startTime || '';
		formData.endTime = e.endTime || '';
		formData.remark = e.remark || '';
		formData.allDay = !!e.allDay;
	} else {
		formData.title = '';
		formData.startDate = date || state.selected;
		formData.endDate = date || state.selected;
		formData.category = state.cat !== 'all' ? state.cat : 'work';
		formData.priority = 'mid';
		formData.startTime = '';
		formData.endTime = '';
		formData.remark = '';
		formData.allDay = true;
	}
	modalVisible.value = true;
}

function onModalClosed() {
	editingId.value = null;
}

async function saveTodo() {
	if (!formData.title.trim()) {
		ElMessage.warning(t('请输入标题'));
		return;
	}
	const payload = {
		title: formData.title.trim(),
		startDate: formData.startDate,
		endDate: formData.endDate,
		category: formData.category,
		priority: formData.priority,
		startTime: formData.allDay ? '' : formData.startTime,
		endTime: formData.allDay ? '' : formData.endTime,
		allDay: formData.allDay ? 1 : 0,
		remark: formData.remark.trim()
	};
	try {
		if (editingId.value) {
			await calendarService.update({ id: editingId.value, ...payload });
			ElMessage.success(t('待办已更新'));
		} else {
			await calendarService.add({ ...payload, done: 0 });
			ElMessage.success(t('待办已添加'));
		}
		modalVisible.value = false;
		await loadList();
		if (!editingId.value) selectDate(payload.startDate);
	} catch (err: any) {
		ElMessage.error(err?.message || t('保存失败'));
	}
}

async function toggleDone(e: TodoItem) {
	const newDone = e.done ? 0 : 1;
	try {
		await calendarService.update({ id: e.id, done: newDone });
		e.done = newDone;
		ElMessage.success(newDone ? t('已完成，干得漂亮') : t('已标记为未完成'));
	} catch (err: any) {
		ElMessage.error(err?.message || t('操作失败'));
	}
}

async function delEvent(e: TodoItem) {
	try {
		await ElMessageBox.confirm(t('删除') + `「${e.title}」？`, t('提示'), { type: 'warning' });
		await calendarService.delete({ ids: [e.id] });
		await loadList();
		if (editingId.value === e.id) modalVisible.value = false;
		ElMessage.success(t('已删除'));
	} catch {}
}

async function delEventById(id: number) {
	const e = allEvents.value.find(x => x.id === id);
	if (e) await delEvent(e);
}

async function addQuick() {
	const title = quickInput.value.trim();
	if (!title) return;
	try {
		await calendarService.add({
			title,
			startDate: state.selected,
			endDate: state.selected,
			startTime: '',
			endTime: '',
			allDay: 1,
			category: quickCat.value,
			priority: 'mid',
			done: 0,
			remark: ''
		});
		quickInput.value = '';
		await loadList();
		ElMessage.success(t('已添加'));
	} catch (err: any) {
		ElMessage.error(err?.message || t('添加失败'));
	}
}

// ---- 拖拽改期 ----
function onDragStart(ev: DragEvent, id: number) {
	dragId = id;
	if (ev.dataTransfer) {
		ev.dataTransfer.effectAllowed = 'move';
		ev.dataTransfer.setData('text/plain', String(id));
	}
}

function onCellDrop(ev: DragEvent, date: string) {
	ev.preventDefault();
	if (!dragId) return;
	const e = allEvents.value.find(x => x.id === dragId);
	if (e && e.startDate !== date) {
		const oldDate = e.startDate;
		calendarService
			.update({ id: e.id, startDate: date })
			.then(() => {
				e.startDate = date;
				state.selected = date;
				ElMessage.success(`${t('已改期')}：${oldDate} → ${date}`);
			})
			.catch(() => ElMessage.error(t('改期失败')));
	}
	dragId = null;
}

// 在模板中绑定 drop 事件需要全局监听
function onGlobalDrop(ev: DragEvent) {
	const target = ev.target as HTMLElement;
	const cell = target.closest('.cal-cell');
	if (cell) {
		const date = cell.getAttribute('data-date');
		if (date) onCellDrop(ev, date);
	}
}

// ---- 数据加载 ----
async function loadList() {
	loading.value = true;
	try {
		const res = await calendarService.list({});
		allEvents.value = (res || []).map((x: any) => ({
			id: x.id,
			title: x.title,
			startDate: x.startDate,
			endDate: x.endDate || x.startDate,
			startTime: x.startTime || '',
			endTime: x.endTime || '',
			allDay: x.allDay ? 1 : 0,
			category: x.category || 'other',
			priority: x.priority || 'mid',
			done: x.done ? 1 : 0,
			remark: x.remark || ''
		}));
	} catch (err: any) {
		ElMessage.error(err?.message || t('加载失败'));
	} finally {
		loading.value = false;
	}
}

onMounted(() => {
	loadList();
	document.addEventListener('drop', onGlobalDrop);
	document.addEventListener('dragover', ev => {
		if (dragId) ev.preventDefault();
	});
});
</script>

<style lang="css" scoped>
.cal-app {
	height: 100%;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	background: #f5f6fa;
	font-size: 14px;
}

/* 主体 */
.cal-body {
	flex: 1;
	min-height: 0;
	display: grid;
	grid-template-columns: 230px minmax(0, 1fr) 320px;
	gap: 12px;
	padding: 12px 18px 16px;
	overflow: hidden;
}
.cal-sidebar,
.cal-main,
.cal-detail {
	min-height: 0;
	overflow: auto;
	display: flex;
	flex-direction: column;
	gap: 12px;
}
.cal-sidebar::-webkit-scrollbar {
	width: 5px;
}
.cal-sidebar::-webkit-scrollbar-thumb {
	background: #d9dce6;
	border-radius: 5px;
}
.cal-sidebar::-webkit-scrollbar-track {
	background: transparent;
}
.cal-detail::-webkit-scrollbar {
	width: 5px;
}
.cal-detail::-webkit-scrollbar-thumb {
	background: #d9dce6;
	border-radius: 5px;
}
.cal-detail::-webkit-scrollbar-track {
	background: transparent;
}

/* 卡片 */
.cal-card {
	background: #fff;
	border: 1px solid #e9ebf2;
	border-radius: 14px;
	box-shadow:
		0 1px 2px rgba(24, 32, 64, 0.04),
		0 8px 24px rgba(24, 32, 64, 0.05);
}

/* 迷你日历 */
.cal-mini-card {
	padding: 12px;
}
.cal-mini-head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	margin-bottom: 10px;
	font-size: 13px;
	font-weight: 700;
}
.cal-mini-head :deep(.el-button) {
	width: 26px;
	height: 26px;
	font-size: 17px;
	padding: 0;
}
.cal-mini-week,
.cal-mini-grid {
	display: grid;
	grid-template-columns: repeat(7, 1fr);
	text-align: center;
}
.cal-mini-week {
	font-size: 11px;
	color: #a9aec0;
	margin-bottom: 4px;
}
.cal-mini-cell {
	position: relative;
	height: 28px;
	display: flex;
	align-items: center;
	justify-content: center;
	font-size: 12px;
	border-radius: 7px;
	color: #555c70;
	cursor: pointer;
}
.cal-mini-cell:hover {
	background: #f2f4fb;
}
.cal-mini-cell.out {
	color: #c8ccd9;
}
.cal-mini-cell.today {
	color: #4c6fff;
	font-weight: 700;
	box-shadow: inset 0 0 0 1px #cfd8ff;
}
.cal-mini-cell.sel {
	background: #4c6fff;
	color: #fff;
	font-weight: 700;
}
.cal-mini-dot {
	position: absolute;
	bottom: 2px;
	left: 50%;
	transform: translateX(-50%);
	width: 4px;
	height: 4px;
	border-radius: 50%;
	background: var(--c);
}

/* 侧边栏分组 */
.cal-side-section {
	padding: 2px;
}
.cal-side-title {
	font-size: 11px;
	font-weight: 700;
	color: #8b90a3;
	letter-spacing: 1px;
	padding: 0 8px 8px;
}
.cal-filter-list,
.cal-cat-list {
	display: flex;
	flex-direction: column;
	gap: 3px;
}
.cal-f-item,
.cal-c-item {
	display: flex;
	align-items: center;
	gap: 10px;
	height: 32px;
	padding: 0 10px;
	border-radius: 8px;
	font-size: 13px;
	color: #5b6175;
	width: 100%;
	text-align: left;
	background: none;
	border: 0;
	cursor: pointer;
}
.cal-f-item:hover,
.cal-c-item:hover {
	background: #eef0f7;
}
.cal-f-item.on,
.cal-c-item.on {
	background: #eef1ff;
	color: #4c6fff;
	font-weight: 600;
}
.cal-fi {
	width: 15px;
	text-align: center;
	font-size: 13px;
	color: #8b90a3;
}
.cal-f-item.on .cal-fi {
	color: #4c6fff;
}
.cal-cnt {
	margin-left: auto;
	font-size: 11px;
	color: #a9aec0;
	font-weight: 600;
}
.cal-c-dot {
	width: 9px;
	height: 9px;
	border-radius: 3px;
	flex: none;
}

/* 完成率 */
.cal-progress-card {
	padding: 14px;
	margin-top: auto;
}
.cal-ring-wrap {
	position: relative;
	width: 118px;
	height: 118px;
	margin: 2px auto 8px;
}
.cal-ring-wrap svg {
	transform: rotate(-90deg);
}
.cal-ring-text {
	position: absolute;
	inset: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
}
.cal-ring-text b {
	font-size: 22px;
}
.cal-ring-text span {
	font-size: 11px;
	color: #8b90a3;
	margin-top: 3px;
}
.cal-progress-note {
	text-align: center;
	font-size: 11px;
	color: #8b90a3;
	line-height: 1.6;
}

/* 主区域 */
.cal-main {
	background: #fff;
	border: 1px solid #e9ebf2;
	border-radius: 14px;
	box-shadow:
		0 1px 2px rgba(24, 32, 64, 0.04),
		0 8px 24px rgba(24, 32, 64, 0.05);
	padding: 16px;
	overflow: hidden;
}
.cal-main-head {
	display: flex;
	align-items: flex-start;
	justify-content: space-between;
	margin-bottom: 12px;
	flex: none;
}
.cal-main-head h1 {
	margin: 0;
	font-size: 18px;
	font-weight: 700;
}
.cal-main-head p {
	margin: 4px 0 0;
	font-size: 12px;
	color: #8b90a3;
}
.cal-view-tabs {
	display: flex;
	gap: 3px;
	background: #f3f4f9;
	padding: 3px;
	border-radius: 9px;
}
.cal-view-tabs button {
	padding: 5px 13px;
	border-radius: 7px;
	font-size: 12px;
	font-weight: 600;
	color: #71778c;
	background: none;
	border: 0;
	cursor: pointer;
}
.cal-view-tabs button.on {
	background: #fff;
	color: #4c6fff;
	box-shadow: 0 1px 4px rgba(24, 32, 64, 0.1);
}

/* 星期头 */
.cal-weekdays {
	display: grid;
	grid-template-columns: repeat(7, 1fr);
	border-bottom: 1px solid #e9ebf2;
	flex: none;
}
.cal-weekdays span {
	padding: 7px 4px 8px;
	text-align: center;
	font-size: 11px;
	font-weight: 600;
	color: #8b90a3;
	letter-spacing: 1px;
}
.cal-weekdays span:first-child,
.cal-weekdays span:nth-child(7) {
	color: #b6bac9;
}

/* 日历网格 */
.cal-grid {
	display: grid;
	grid-template-columns: repeat(7, 1fr);
	grid-template-rows: repeat(6, minmax(0, 1fr));
	gap: 1px;
	background: #e9ebf2;
	border: 1px solid #e9ebf2;
	border-radius: 12px;
	overflow: hidden;
	flex: 1;
	min-height: 0;
}
.cal-grid.week-view {
	grid-template-rows: minmax(0, 1fr);
	min-height: 0;
}
.cal-cell {
	background: #fff;
	padding: 6px;
	min-width: 0;
	cursor: pointer;
	position: relative;
	transition: background 0.12s;
	overflow: hidden;
}
.cal-cell:hover {
	background: #fafbff;
}
.cal-cell.out {
	background: #fbfbfd;
}
.cal-cell.out .cal-dnum {
	color: #c3c7d5;
}
.cal-cell.sel {
	background: #f7f9ff;
	box-shadow: inset 0 0 0 2px #4c6fff;
}
.cal-cell-head {
	display: flex;
	align-items: center;
	gap: 5px;
	height: 20px;
	margin-bottom: 3px;
}
.cal-dnum {
	font-size: 12px;
	font-weight: 700;
	color: #4a5064;
	min-width: 20px;
	text-align: center;
	padding: 2px 3px;
	border-radius: 5px;
}
.cal-cell.today .cal-dnum {
	background: #4c6fff;
	color: #fff;
}
.cal-today-tag {
	font-size: 10px;
	color: #fff;
	background: #4c6fff;
	padding: 1px 5px;
	border-radius: 4px;
	font-weight: 600;
}
.cal-cell-add {
	margin-left: auto;
	width: 20px;
	height: 20px;
	border-radius: 5px;
	font-size: 14px;
	color: #a9aec0;
	opacity: 0;
	line-height: 1;
	background: none;
	border: 0;
	cursor: pointer;
}
.cal-cell:hover .cal-cell-add {
	opacity: 1;
}
.cal-cell-add:hover {
	background: #e9ecff;
	color: #4c6fff;
}
.cal-cell-events {
	display: flex;
	flex-direction: column;
	gap: 3px;
}

/* 待办 chip */
.cal-chip {
	display: flex;
	align-items: center;
	gap: 5px;
	height: 20px;
	padding: 0 5px;
	border-radius: 5px;
	background: var(--s);
	color: #3a4155;
	font-size: 11px;
	cursor: pointer;
	overflow: hidden;
	border-left: 2px solid var(--c);
}
.cal-chip:hover {
	filter: brightness(0.97);
}
.cal-chip-dot {
	width: 5px;
	height: 5px;
	border-radius: 50%;
	background: var(--c);
	flex: none;
}
.cal-chip-time {
	color: var(--c);
	font-weight: 700;
	flex: none;
	font-size: 10px;
}
.cal-chip-title {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.cal-chip.done {
	opacity: 0.55;
}
.cal-chip.done .cal-chip-title {
	text-decoration: line-through;
}
.cal-chip.prio-high .cal-chip-title {
	font-weight: 700;
}
.cal-more {
	font-size: 10px;
	color: #8b90a3;
	padding-left: 5px;
	cursor: pointer;
}
.cal-more:hover {
	color: #4c6fff;
}
.cal-grid.week-view .cal-cell {
	padding: 10px;
}
.cal-grid.week-view .cal-chip {
	height: 24px;
	font-size: 12px;
}

/* 清单视图 */
.cal-agenda {
	flex: 1;
	overflow: auto;
	display: flex;
	flex-direction: column;
	gap: 10px;
	padding-top: 4px;
}
.cal-agenda-group {
	display: grid;
	grid-template-columns: 72px 1fr;
	gap: 12px;
	padding: 10px 4px;
	border-bottom: 1px solid #f1f2f7;
}
.cal-agenda-date {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	padding-top: 4px;
}
.cal-agenda-date b {
	font-size: 22px;
	line-height: 1;
	color: #4c6fff;
}
.cal-agenda-date span {
	font-size: 11px;
	color: #8b90a3;
	margin-top: 5px;
}
.cal-agenda-date.is-today b {
	background: #4c6fff;
	color: #fff;
	border-radius: 7px;
	padding: 3px 6px;
}
.cal-agenda-items {
	display: flex;
	flex-direction: column;
	gap: 6px;
}
.cal-agenda-item {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 8px 11px;
	border-radius: 9px;
	background: #fafbfe;
	border: 1px solid #f1f2f7;
	cursor: pointer;
}
.cal-agenda-item:hover {
	border-color: #d5dcff;
	background: #f7f9ff;
}
.cal-agenda-bar {
	width: 3px;
	height: 22px;
	border-radius: 3px;
	background: var(--c);
	flex: none;
}
.cal-agenda-txt {
	flex: 1;
	min-width: 0;
}
.cal-agenda-t1 {
	font-size: 13px;
	font-weight: 600;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.cal-agenda-t1.done {
	text-decoration: line-through;
	color: #a9aec0;
}
.cal-agenda-t2 {
	font-size: 11px;
	color: #8b90a3;
	margin-top: 3px;
}

/* 空状态 */
.cal-empty {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 10px;
	padding: 40px 10px;
	color: #8b90a3;
	font-size: 12px;
	text-align: center;
	line-height: 1.7;
}
.cal-empty-circle {
	width: 48px;
	height: 48px;
	border-radius: 50%;
	background: #f1f3fa;
	display: flex;
	align-items: center;
	justify-content: center;
}
.cal-empty-circle i {
	width: 18px;
	height: 18px;
	border: 2px solid #c7cde0;
	border-radius: 5px;
	display: block;
}

/* 详情面板 */
.cal-detail {
	background: #fff;
	border: 1px solid #e9ebf2;
	border-radius: 14px;
	box-shadow:
		0 1px 2px rgba(24, 32, 64, 0.04),
		0 8px 24px rgba(24, 32, 64, 0.05);
	overflow: hidden;
	gap: 0;
}
.cal-detail-head {
	padding: 16px;
	border-bottom: 1px solid #e9ebf2;
	flex: none;
}
.cal-detail-date {
	font-size: 20px;
	font-weight: 700;
}
.cal-detail-week {
	font-size: 12px;
	color: #8b90a3;
	margin-top: 3px;
}
.cal-detail-progress {
	display: flex;
	align-items: center;
	gap: 10px;
	margin-top: 12px;
}
.cal-detail-bar {
	flex: 1;
	height: 6px;
	background: #eef0f6;
	border-radius: 6px;
	overflow: hidden;
}
.cal-detail-bar i {
	display: block;
	height: 100%;
	background: linear-gradient(90deg, #5b78ff, #8a7bff);
	border-radius: 6px;
	transition: width 0.3s;
}
.cal-detail-progress span {
	font-size: 11px;
	color: #8b90a3;
	white-space: nowrap;
}
.cal-quick-add {
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 10px 12px;
	border-bottom: 1px solid #e9ebf2;
	flex: none;
}
.cal-quick-cat {
	width: 90px;
	flex: none;
}
.cal-detail-list {
	flex: 1;
	overflow: auto;
	padding: 4px 0;
}
.cal-detail-list::-webkit-scrollbar {
	width: 5px;
}
.cal-detail-list::-webkit-scrollbar-thumb {
	background: #d9dce6;
	border-radius: 5px;
}
.cal-detail-list::-webkit-scrollbar-track {
	background: transparent;
}
.cal-todo {
	display: flex;
	align-items: flex-start;
	gap: 10px;
	padding: 11px 14px;
	border-bottom: 1px solid #f1f2f7;
	position: relative;
}
.cal-todo:hover {
	background: #fafbff;
}
.cal-check {
	width: 18px;
	height: 18px;
	border: 2px solid #cbd1e1;
	border-radius: 5px;
	flex: none;
	margin-top: 1px;
	display: flex;
	align-items: center;
	justify-content: center;
	color: #fff;
	font-size: 11px;
	background: none;
	cursor: pointer;
}
.cal-check:hover {
	border-color: #4c6fff;
}
.cal-todo.done .cal-check {
	background: #10b981;
	border-color: #10b981;
}
.cal-todo-main {
	flex: 1;
	min-width: 0;
	cursor: pointer;
}
.cal-todo-title {
	font-size: 13px;
	font-weight: 600;
	line-height: 1.45;
	word-break: break-word;
}
.cal-todo.done .cal-todo-title {
	text-decoration: line-through;
	color: #a9aec0;
}
.cal-todo-meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 7px;
	margin-top: 5px;
	font-size: 10px;
	color: #8b90a3;
}
.cal-tag {
	padding: 2px 6px;
	border-radius: 4px;
	font-weight: 600;
}
.cal-prio {
	color: var(--pc);
	font-weight: 600;
}
.cal-todo-note {
	margin-top: 5px;
	font-size: 11px;
	color: #8b90a3;
	line-height: 1.6;
	white-space: pre-wrap;
	word-break: break-word;
}
.cal-todo-del {
	opacity: 0;
	color: #a9aec0;
	font-size: 16px;
	padding: 0 2px;
	line-height: 1;
	flex: none;
	background: none;
	border: 0;
	cursor: pointer;
}
.cal-todo:hover .cal-todo-del {
	opacity: 1;
}
.cal-todo-del:hover {
	color: #ef4444;
}
.cal-detail-foot {
	padding: 8px 14px;
	border-top: 1px solid #e9ebf2;
	font-size: 11px;
	color: #a9aec0;
	flex: none;
}

/* 弹框表单 */
.cal-form :deep(.el-form-item) {
	margin-bottom: 14px;
}
.cal-form :deep(.el-form-item__label) {
	font-size: 12px;
	font-weight: 600;
	color: #737a8e;
	padding-bottom: 4px;
}

/* 响应式 */
@media (max-width: 1200px) {
	.cal-body {
		grid-template-columns: 200px minmax(0, 1fr) 290px;
		gap: 10px;
		padding: 10px;
	}
}
@media (max-width: 1000px) {
	.cal-body {
		grid-template-columns: minmax(0, 1fr) 290px;
	}
	.cal-sidebar {
		display: none;
	}
}
</style>
