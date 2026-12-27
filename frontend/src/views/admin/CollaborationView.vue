<template>
  <AppLayout>
    <div class="space-y-6">
      <SmartOpsPageHeader
        :title="isClean ? '团队管理' : t('companySites.adminTitle')"
        :description="isClean ? '集中管理团队钱包余额、专属号池开通状态与增强模式（CRAG）席位配额。' : t('companySites.adminDescription')"
      >
        <template #badges>
          <NewFeatureBadge :notice-id="NEW_FEATURE_NOTICES.companyCollaboration" :user-id="auth.user?.id" />
        </template>
      </SmartOpsPageHeader>
      <p v-if="error" role="alert" class="rounded-xl bg-red-50 p-4 text-red-700 dark:bg-red-900/20 dark:text-red-300">{{ error }}</p>

      <!-- Primary Card: Team Management -->
      <div class="card space-y-4 p-6" data-testid="admin-teams-primary-card">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold text-gray-900 dark:text-white">团队列表 · 钱包余额与增强模式配额</h2>
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              操作说明：点击「调账」直接充值、扣款或设置团队钱包余额（自动记录流水）；勾选「增强模式」并填写席位上限后点击「保存」生效；「专属子池」展示该团队 Claude / Codex 隔离号池状态。
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input
              v-model.trim="teamSearch"
              type="search"
              class="input w-56 text-sm"
              placeholder="搜索团队名称、ID 或所有者..."
              data-testid="admin-team-search-input"
            />
            <button class="btn btn-secondary" type="button" :disabled="busy" @click="action(load)">刷新列表</button>
          </div>
        </div>
        <div v-if="!teams.length" class="py-6 text-center text-sm text-gray-500">暂无团队</div>
        <div v-else-if="!filteredTeams.length" class="py-6 text-center text-sm text-gray-500">未找到匹配的团队</div>
        <div v-else class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200 text-left text-sm dark:divide-dark-700">
            <thead>
              <tr class="text-gray-500 dark:text-gray-400">
                <th class="py-2 pr-4 font-medium">ID</th>
                <th class="py-2 pr-4 font-medium">团队名称</th>
                <th class="py-2 pr-4 font-medium">所有者</th>
                <th class="py-2 pr-4 font-medium">状态</th>
                <th class="py-2 pr-4 font-medium">钱包余额</th>
                <th class="py-2 pr-4 font-medium">专属子池</th>
                <th class="py-2 pr-4 font-medium">增强模式</th>
                <th class="py-2 pr-4 font-medium">席位上限</th>
                <th class="py-2 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 dark:divide-dark-700">
              <tr v-for="team in filteredTeams" :key="team.team_id">
                <td class="py-3 pr-4 tabular-nums text-gray-500">#{{ team.team_id }}</td>
                <td class="py-3 pr-4 font-medium text-gray-900 dark:text-white">{{ team.team_name }}</td>
                <td class="py-3 pr-4 text-gray-500 dark:text-gray-400">{{ team.owner_email || '-' }}</td>
                <td class="py-3 pr-4">
                  <span
                    class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
                    :class="team.team_status === 'active'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                      : 'bg-gray-100 text-gray-600 dark:bg-dark-700 dark:text-gray-300'"
                  >
                    {{ team.team_status }}
                  </span>
                </td>
                <td class="py-3 pr-4 font-medium tabular-nums" :data-testid="`admin-team-balance-${team.team_id}`">${{ Number(team.balance ?? 0).toFixed(4) }}</td>
                <td class="py-3 pr-4 text-xs text-gray-600 dark:text-gray-300">
                  <template v-if="liveTeamPlatformChips(team.team_id).length > 0">
                    <div class="flex flex-wrap gap-1">
                      <span
                        v-for="chip in liveTeamPlatformChips(team.team_id)"
                        :key="chip.platform"
                        :title="chip.tooltip"
                        class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
                        :class="chip.pillClass"
                      >
                        <span class="h-1.5 w-1.5 rounded-full" :class="chip.dotClass" />
                        <span>{{ chip.text }}</span>
                      </span>
                    </div>
                  </template>
                  <span v-else-if="!team.pools.length">-</span>
                  <span v-else class="inline-flex flex-wrap gap-1.5">
                    <span
                      v-for="pool in team.pools"
                      :key="pool.platform"
                      class="rounded bg-gray-100 px-2 py-0.5 dark:bg-dark-700"
                    >
                      {{ pool.platform === 'openai' ? 'Codex' : pool.platform === 'gemini' ? 'Gemini' : 'Claude' }} · {{ pool.status }}
                    </span>
                  </span>
                </td>
                <td class="py-3 pr-4">
                  <label class="inline-flex items-center gap-2">
                    <input v-model="quotaDrafts[team.team_id].allow_crag" type="checkbox" />
                    <span class="text-xs">{{ quotaDrafts[team.team_id].allow_crag ? '已开通' : '未开通' }}</span>
                  </label>
                </td>
                <td class="py-3 pr-4">
                  <input
                    v-model.number="quotaDrafts[team.team_id].max_crag_slots"
                    type="number"
                    min="0"
                    max="1000"
                    step="1"
                    :disabled="!quotaDrafts[team.team_id].allow_crag"
                    class="input w-24"
                  />
                </td>
                <td class="py-3 text-right">
                  <div class="inline-flex items-center justify-end gap-2">
                    <button
                      class="btn btn-secondary"
                      type="button"
                      :disabled="busy || team.team_status === 'dissolved'"
                      :data-testid="`admin-team-manage-pool-${team.team_id}`"
                      @click="openPoolDrawer(team)"
                    >
                      运维号池
                    </button>
                    <button
                      class="btn btn-secondary"
                      type="button"
                      :disabled="busy || team.team_status === 'dissolved'"
                      :data-testid="`admin-team-adjust-balance-${team.team_id}`"
                      @click="openBalanceModal(team)"
                    >
                      调账
                    </button>
                    <button
                      class="btn btn-primary"
                      type="button"
                      :disabled="busy || savingTeamId === team.team_id"
                      @click="saveTeamQuota(team.team_id)"
                    >
                      {{ savingTeamId === team.team_id ? '保存中...' : '保存' }}
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Balance Adjust Modal -->
      <div
        v-if="balanceTarget"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="调整团队钱包余额"
        @click.self="closeBalanceModal"
      >
        <form class="card w-full max-w-md space-y-4 p-6 shadow-xl" @submit.prevent="submitTeamBalance">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="text-lg font-semibold">调整团队钱包余额</h3>
              <p class="text-sm text-gray-500">{{ balanceTarget.team_name }} (#{{ balanceTarget.team_id }}) · 当前余额 <strong class="tabular-nums">${{ Number(balanceTarget.balance ?? 0).toFixed(4) }}</strong></p>
            </div>
            <button class="text-sm text-gray-400 hover:text-gray-600" type="button" :disabled="adjustingBalance" @click="closeBalanceModal">关闭</button>
          </div>
          <div class="space-y-1.5">
            <label class="block text-sm font-medium">操作类型</label>
            <select v-model="balanceForm.operation" class="input w-full" :disabled="adjustingBalance">
              <option value="add">充值（增加）</option>
              <option value="subtract">扣款（减少）</option>
              <option value="set">设为指定金额</option>
            </select>
          </div>
          <div class="space-y-1.5">
            <label class="block text-sm font-medium">金额（USD）</label>
            <input
              v-model="balanceForm.amount"
              type="number"
              min="0"
              max="1000000"
              step="0.01"
              required
              class="input w-full tabular-nums"
              placeholder="例如 100"
              :disabled="adjustingBalance"
            />
            <p
              v-if="projectedBalance !== null"
              class="text-xs tabular-nums"
              :class="projectedBalance < 0 ? 'font-medium text-red-600' : 'text-gray-500'"
            >
              调整后预计余额：${{ projectedBalance.toFixed(4) }}
              <span v-if="projectedBalance < 0">（余额不能小于 0）</span>
            </p>
          </div>
          <div class="space-y-1.5">
            <label class="block text-sm font-medium">备注（可选）</label>
            <input
              v-model.trim="balanceForm.note"
              type="text"
              maxlength="500"
              class="input w-full"
              placeholder="例如：线下对公转账充值 / 活动赠送"
              :disabled="adjustingBalance"
            />
          </div>
          <p v-if="balanceError" role="alert" class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{{ balanceError }}</p>
          <div class="flex justify-end gap-2 pt-2">
            <button class="btn btn-secondary" type="button" :disabled="adjustingBalance" @click="closeBalanceModal">取消</button>
            <button
              class="btn btn-primary"
              type="submit"
              :disabled="adjustingBalance || !canSubmitBalance"
            >
              {{ adjustingBalance ? '提交中...' : '确认调账' }}
            </button>
          </div>
        </form>
      </div>

      <!-- Secondary Collapsible Section: Subsites & Global Collaboration Switches -->
      <details
        class="card overflow-hidden"
        :open="!isClean || settings.subsites_enabled"
        data-testid="collaboration-subsites-section"
      >
        <summary class="flex cursor-pointer items-center justify-between gap-2 px-6 py-4 text-sm font-semibold text-gray-800 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-dark-800/60">
          <span>分站与系统开关（低频配置）</span>
          <span class="text-xs font-normal text-gray-500 dark:text-gray-400">
            团队功能：{{ settings.teams_enabled ? '已开启' : '已关闭' }} · 分站功能：{{ settings.subsites_enabled ? '已开启' : '未启用' }}
          </span>
        </summary>
        <div class="space-y-5 border-t border-gray-100 p-6 dark:border-dark-700">
          <form class="flex flex-wrap items-center gap-6 rounded-xl border border-gray-200 p-4 dark:border-dark-700" @submit.prevent="saveSettings">
            <label class="flex items-center gap-2 text-sm"><input v-model="settings.teams_enabled" type="checkbox"/>{{ t('companySites.teamsEnabled') }}</label>
            <label class="flex items-center gap-2 text-sm"><input v-model="settings.subsites_enabled" type="checkbox"/>{{ t('companySites.subsitesEnabled') }}</label>
            <button class="btn btn-primary" :disabled="busy">{{ t('companySites.saveSettings') }}</button>
          </form>

          <template v-if="!isClean || settings.subsites_enabled">
            <form class="space-y-4 rounded-xl border border-gray-200 p-4 dark:border-dark-700" @submit.prevent="saveSettings">
              <div class="flex items-center gap-2">
                <h3 class="text-base font-semibold">{{ t('companySites.title') }}</h3>
                <NewFeatureBadge :notice-id="NEW_FEATURE_NOTICES.substationCenter" :user-id="auth.user?.id" />
              </div>
              <label class="block max-w-xs text-sm">{{ t('companySites.openingFee') }}<input v-model.number="settings.subsite_opening_fee" type="number" min="0" max="100000" step="0.01" class="input mt-2 w-full"/></label>
              <p class="text-xs text-gray-500">{{ t('companySites.openingFeeHint') }}</p>
              <label class="block text-sm">{{ t('companySites.platformSuffixes') }}<textarea v-model="suffixText" rows="3" class="input mt-2 w-full" placeholder="zhake.win"></textarea></label>
              <p class="text-xs text-gray-500">{{ t('companySites.platformSuffixesHint') }}</p>
              <label class="block text-sm">{{ t('companySites.platformReservedPrefixes') }}<textarea v-model="reservedText" rows="4" class="input mt-2 w-full" placeholder="admin"></textarea></label>
              <p class="text-xs text-gray-500">{{ t('companySites.platformReservedPrefixesHint') }}</p>
              <label class="block max-w-xs text-sm">{{ t('companySites.platformPrefixMinLength') }}<input v-model.number="settings.subsite_platform_prefix_min_length" type="number" min="1" max="63" step="1" class="input mt-2 w-full"/></label>
              <p class="text-xs text-gray-500">{{ t('companySites.platformPrefixMinLengthHint') }}</p>
              <button class="btn btn-primary" :disabled="busy">{{ t('companySites.saveSettings') }}</button>
            </form>

            <div class="space-y-4 rounded-xl border border-gray-200 p-4 dark:border-dark-700">
              <h3 class="text-base font-semibold">{{ t('companySites.title') }}</h3>
              <div v-if="!sites.length" class="text-sm text-gray-500">暂无分站记录</div>
              <div v-for="s in sites" :key="s.id" class="flex flex-wrap items-center justify-between gap-3 border-b pb-4 last:border-b-0 last:pb-0 dark:border-dark-700">
                <div>
                  <strong>{{ s.site_name }}</strong>
                  <p class="text-sm text-gray-500">
                    {{ t('companySites.owner') }} #{{ s.owner_user_id }} · {{ t(`companySites.status.${s.status}`) }}
                    <span v-if="s.opening_fee_status === 'charged'"> · {{ t('companySites.feeStatus.charged') }} {{ s.opening_fee_amount }}</span>
                    <span v-else-if="s.opening_fee_status === 'refunded'"> · {{ t('companySites.feeStatus.refunded') }}</span>
                  </p>
                </div>
                <div class="flex gap-2">
                  <button class="btn btn-secondary" :disabled="busy" @click="selectSite(s)">{{ t('companySites.pricing') }}</button>
                  <button v-if="s.status !== 'active' && s.status !== 'closed'" class="btn btn-primary" :disabled="busy" @click="status(s, 'active')">{{ t('companySites.approve') }}</button>
                  <button v-if="s.status === 'active'" class="btn btn-secondary" :disabled="busy" @click="status(s, 'suspended')">{{ t('companySites.suspend') }}</button>
                </div>
              </div>
            </div>

            <template v-if="selected">
              <form class="grid gap-4 rounded-xl border border-gray-200 p-4 sm:grid-cols-4 dark:border-dark-700" @submit.prevent="saveRate">
                <h3 class="font-semibold sm:col-span-4">{{ selected.site_name }} · {{ t('companySites.pricing') }}</h3>
                <label class="text-sm">{{ t('companySites.group') }}<select v-model.number="rate.group_id" required class="input mt-2 w-full"><option v-for="g in groups" :key="g.id" :value="g.id">{{ g.name }}</option></select></label>
                <label class="text-sm">{{ t('companySites.purchase') }}<input v-model.number="rate.purchase_multiplier" type="number" min="0" max="100" step="0.000001" required class="input mt-2 w-full"/></label>
                <label class="text-sm">{{ t('companySites.sale') }}<input v-model.number="rate.sell_multiplier" type="number" :min="rate.purchase_multiplier" max="100" step="0.000001" required class="input mt-2 w-full"/></label>
                <button class="btn btn-primary self-end" :disabled="busy">{{ t('common.save') }}</button>
                <ul class="text-sm sm:col-span-4">
                  <li v-for="g in prices" :key="g.group_id" class="flex justify-between border-t py-2 dark:border-dark-700"><span>{{ g.group_name }}</span><span>{{ g.purchase_multiplier }}× → {{ g.sell_multiplier }}×</span></li>
                </ul>
              </form>
              <form class="grid gap-4 rounded-xl border border-gray-200 p-4 sm:grid-cols-3 dark:border-dark-700" @submit.prevent="settle">
                <h3 class="font-semibold sm:col-span-3">{{ t('companySites.settle') }}</h3>
                <p class="text-sm text-gray-500 sm:col-span-3">{{ t('companySites.settleHint') }}</p>
                <label class="text-sm">{{ t('companySites.operation') }}<input v-model="operation" minlength="8" maxlength="128" required class="input mt-2 w-full"/></label>
                <label class="text-sm">{{ t('companySites.settleStart') }}<input v-model="start" type="datetime-local" required class="input mt-2 w-full"/></label>
                <label class="text-sm">{{ t('companySites.settleEnd') }}<input v-model="end" type="datetime-local" required class="input mt-2 w-full"/></label>
                <button class="btn btn-primary sm:col-span-3" :disabled="busy">{{ t('companySites.settle') }}</button>
              </form>
            </template>
          </template>
        </div>
      </details>

      <TotpStepUpDialog :controller="stepUp"/>
      <AdminTeamPoolDrawer
        :show="Boolean(poolDrawerTarget)"
        :team-id="poolDrawerTarget?.teamId ?? null"
        :team-name="poolDrawerTarget?.teamName ?? ''"
        :channel-id="poolDrawerTarget?.channelId ?? null"
        @close="poolDrawerTarget = null"
        @updated="loadTeamHealth(true)"
      />
    </div>
  </AppLayout>
</template>
<script setup lang="ts">
import {computed,onMounted,reactive,ref} from 'vue';import {useI18n} from 'vue-i18n';import AppLayout from '@/components/layout/AppLayout.vue';import SmartOpsPageHeader from '@/components/admin/operations/SmartOpsPageHeader.vue';import NewFeatureBadge from '@/components/common/NewFeatureBadge.vue';import {NEW_FEATURE_NOTICES} from '@/constants/newFeatureNotices';import {useAuthStore,useAppStore} from '@/stores';import {apiClient} from '@/api/client';import {useStepUp,isStepUpCancelled} from '@/composables/useStepUp';import TotpStepUpDialog from '@/components/auth/TotpStepUpDialog.vue';import type {Subsite,SubsiteGroup} from '@/api/subsites';import {extractTeamErrorMessage} from '@/utils/teamFormat';import {useUIProfile} from '@/config/uiProfile';import AdminTeamPoolDrawer from '@/components/admin/channel/AdminTeamPoolDrawer.vue';import {getChannelsHealth,type ChannelHealthEntry} from '@/api/admin/channelHealth';import {formatTeamPlatformChips} from '@/components/admin/channel/channelHealthUtils'
const {t}=useI18n();const auth=useAuthStore();const app=useAppStore();const stepUp=useStepUp();const {isClean}=useUIProfile();const busy=ref(false);const error=ref('');const teamSearch=ref('');const sites=ref<Subsite[]>([]);const selected=ref<Subsite|null>(null);const groups=ref<{id:number;name:string}[]>([]);const prices=ref<SubsiteGroup[]>([]);const settings=reactive({teams_enabled:false,subsites_enabled:false,subsite_opening_fee:0,subsite_platform_prefix_min_length:5});const suffixText=ref('');const reservedText=ref('');const rate=reactive({group_id:0,purchase_multiplier:1,sell_multiplier:1,enabled:true,display_name:''});const operation=ref('');const start=ref('');const end=ref('')
interface AdminTeamPoolItem {
  team_id: number
  team_name: string
  team_status: string
  owner_email?: string
  allow_crag: boolean
  max_crag_slots: number
  balance: number
  frozen_balance?: number
  pools: Array<{ platform: string; status: string }>
}
interface AdminTeamBalanceAdjustResp {
  team_id: number
  balance_before: number
  balance_after: number
  delta: number
  adjusted: boolean
}
const teams=ref<AdminTeamPoolItem[]>([])
const teamHealthById=ref<Record<number,ChannelHealthEntry>>({})
const poolDrawerTarget=ref<{teamId:number;teamName:string;channelId:number|null}|null>(null)
const liveTeamPlatformChips=(teamId:number)=>formatTeamPlatformChips(teamHealthById.value[teamId]?.team_pool)
const openPoolDrawer=(team:AdminTeamPoolItem)=>{const h=teamHealthById.value[team.team_id];poolDrawerTarget.value={teamId:team.team_id,teamName:team.team_name,channelId:h?.channel_id??null}}
async function loadTeamHealth(refresh=false){try{const res=await getChannelsHealth(refresh);const map:Record<number,ChannelHealthEntry>={};for(const entry of Object.values(res?.channels||{})){if(entry.kind==='team_exclusive'&&entry.team_id){map[entry.team_id]=entry}}teamHealthById.value=map}catch{/* non-blocking */}}
const filteredTeams=computed(()=>{const q=teamSearch.value.toLowerCase();if(!q)return teams.value;return teams.value.filter(t=>`${t.team_id} ${t.team_name} ${t.owner_email||''}`.toLowerCase().includes(q))})
const quotaDrafts=reactive<Record<number,{allow_crag:boolean;max_crag_slots:number}>>({})
const savingTeamId=ref<number|null>(null)
const balanceTarget=ref<AdminTeamPoolItem|null>(null)
const balanceForm=reactive<{operation:'add'|'subtract'|'set';amount:string|number;note:string}>({operation:'add',amount:'',note:''})
const adjustingBalance=ref(false)
const balanceError=ref('')
const parsedBalanceAmount=computed(()=>{const raw=String(balanceForm.amount??'').trim();if(!raw)return null;const n=Number(raw);return Number.isFinite(n)?n:null})
const projectedBalance=computed(()=>{if(!balanceTarget.value||parsedBalanceAmount.value===null)return null;const cur=Number(balanceTarget.value.balance??0);const amt=parsedBalanceAmount.value;if(balanceForm.operation==='add')return cur+amt;if(balanceForm.operation==='subtract')return cur-amt;return amt})
const canSubmitBalance=computed(()=>{const amt=parsedBalanceAmount.value;if(!balanceTarget.value||amt===null||amt>1000000)return false;if(balanceForm.operation==='set')return amt>=0;return amt>0&&(projectedBalance.value??-1)>=0})
const openBalanceModal=(team:AdminTeamPoolItem)=>{balanceTarget.value=team;balanceForm.operation='add';balanceForm.amount='';balanceForm.note='';balanceError.value=''}
const closeBalanceModal=()=>{if(adjustingBalance.value)return;balanceTarget.value=null;balanceError.value=''}
const submitTeamBalance=async()=>{if(!balanceTarget.value||!canSubmitBalance.value||adjustingBalance.value)return;const target=balanceTarget.value;const amt=parsedBalanceAmount.value!;adjustingBalance.value=true;balanceError.value='';try{const res=await apiClient.post<AdminTeamBalanceAdjustResp>(`/admin/teams/${target.team_id}/balance`,{operation:balanceForm.operation,amount:amt,note:balanceForm.note.trim()});const nextBalance=Number(res.data?.balance_after??target.balance);const row=teams.value.find(item=>item.team_id===target.team_id);if(row)row.balance=nextBalance;target.balance=nextBalance;app.showSuccess(res.data?.adjusted?`已调整「${target.team_name}」余额至 $${nextBalance.toFixed(4)}`:'余额未发生变化');balanceTarget.value=null}catch(e){balanceError.value=extractTeamErrorMessage(e,t('common.error'))}finally{adjustingBalance.value=false}}
async function action(fn:()=>Promise<unknown>){if(busy.value)return;busy.value=true;error.value='';try{await fn()}catch(e){if(!isStepUpCancelled(e))error.value=extractTeamErrorMessage(e,t('common.error'))}finally{busy.value=false}}
async function load(){const [a,b,c,d]=await Promise.all([apiClient.get('/admin/collaboration/settings'),apiClient.get<Subsite[]>('/admin/subsites'),apiClient.get<{items:{id:number;name:string}[]}>('/admin/groups',{params:{page_size:100}}),apiClient.get<{items:AdminTeamPoolItem[]}>('/admin/teams/exclusive-pools')]);Object.assign(settings,a.data);suffixText.value=((a.data as {subsite_platform_domain_suffixes?:string[]}).subsite_platform_domain_suffixes||[]).join('\n');reservedText.value=((a.data as {subsite_platform_reserved_prefixes?:string[]}).subsite_platform_reserved_prefixes||[]).join('\n');sites.value=b.data;groups.value=c.data.items||[];const list=d.data.items||[];teams.value=list;for(const item of list){quotaDrafts[item.team_id]={allow_crag:Boolean(item.allow_crag),max_crag_slots:Number(item.max_crag_slots||0)}}void loadTeamHealth(false)}
const saveTeamQuota=async(teamId:number)=>{const draft=quotaDrafts[teamId];if(!draft)return;const quota=Math.max(0,Math.min(1000,Math.trunc(Number(draft.max_crag_slots||0))));savingTeamId.value=teamId;error.value='';try{await apiClient.put(`/admin/teams/${teamId}/crag-quota`,{allow_crag:draft.allow_crag,max_crag_slots:draft.allow_crag?quota:0});draft.max_crag_slots=draft.allow_crag?quota:0;app.showSuccess('已保存团队增强模式配额')}catch(e){error.value=extractTeamErrorMessage(e,t('common.error'))}finally{savingTeamId.value=null}}
const saveSettings=()=>action(async()=>{const payload={...settings,subsite_platform_domain_suffixes:suffixText.value.split('\n').map(s=>s.trim()).filter(Boolean),subsite_platform_reserved_prefixes:reservedText.value.split('\n').map(s=>s.trim().toLowerCase()).filter(Boolean)};await stepUp.run(()=>apiClient.put('/admin/collaboration/settings',payload));await app.fetchPublicSettings(true)})
const status=(s:Subsite,value:string)=>action(async()=>{await stepUp.run(()=>apiClient.put(`/admin/subsites/${s.id}/status`,{status:value}));await load()})
const selectSite=(s:Subsite)=>action(async()=>{selected.value=s;prices.value=(await apiClient.get<SubsiteGroup[]>(`/admin/subsites/${s.id}/groups`)).data})
const saveRate=()=>action(async()=>{if(!selected.value)return;const id=selected.value.id;await stepUp.run(()=>apiClient.put(`/admin/subsites/${id}/groups`,rate));prices.value=(await apiClient.get<SubsiteGroup[]>(`/admin/subsites/${id}/groups`)).data})
const settle=()=>action(async()=>{if(!selected.value)return;await stepUp.run(()=>apiClient.post(`/admin/subsites/${selected.value?.id}/settle`,{operation_id:operation.value,start:new Date(start.value).toISOString(),end:new Date(end.value).toISOString()}));app.showSuccess(t('common.success'))})
onMounted(()=>action(load))
</script>
