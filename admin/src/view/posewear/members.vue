<template>
  <div class="gva-table-box members-page">
    <form class="tools" @submit.prevent="search">
      <el-input v-model="query" placeholder="搜索用户 ID、用户名、显示名称或 Linux DO" aria-label="搜索用户" clearable/>
      <el-select v-model="adultStatus" placeholder="18+ 审批状态" aria-label="18+ 审批状态" clearable @change="search">
        <el-option v-for="(label,value) in adultLabels" :key="value" :label="label" :value="value"/>
      </el-select>
      <el-select v-model="status" placeholder="账号状态" aria-label="账号状态" clearable @change="search"><el-option label="正常" value="enabled"/><el-option label="已冻结" value="frozen"/></el-select>
      <el-button type="primary" native-type="submit">搜索</el-button>
      <el-button @click="advanced=!advanced" :aria-expanded="advanced">更多筛选</el-button>
      <el-button @click="clear">重置</el-button>
    </form>
    <div v-if="advanced" class="advanced">
      <label><span>登录方式</span><el-select v-model="loginType" clearable placeholder="全部"><el-option label="Linux DO 已绑定" value="linuxdo"/><el-option label="已设置密码" value="password"/></el-select></label>
      <label><span>登录 / 注册 IP</span><el-input v-model="ip" clearable placeholder="IPv4 或 IPv6，包含历史登录" @keyup.enter="search"/></label>
      <label><span>创建日期（北京时间）</span><el-date-picker v-model="createdRange" type="daterange" value-format="YYYY-MM-DD" range-separator="至" start-placeholder="开始日期" end-placeholder="结束日期"/></label>
      <label><span>排序</span><el-select v-model="sort" @change="search"><el-option label="最新创建" value="createdAt"/><el-option label="最近登录" value="lastLoginAt"/></el-select></label>
    </div>
    <div class="list-note"><span>每行一位用户 · 共 {{total}} 位</span><span>时间为北京时间（UTC+8）</span></div>
    <p v-if="error" class="error" role="alert">{{error}} <el-button link @click="load">重试</el-button></p>
    <el-table :data="rows" v-loading="loading" row-key="id" :max-height="tableHeight" stripe>
      <el-table-column label="用户" min-width="220">
        <template #default="{row}"><div class="user-cell"><strong>{{row.name || row.username}}</strong><span :title="row.username">{{row.username}}</span><small :title="row.id">ID：{{row.id}}</small></div></template>
      </el-table-column>
      <el-table-column label="登录方式" min-width="175">
        <template #default="{row}"><div class="identity-cell"><div><el-tag v-if="row.linuxdoBound" size="small">Linux DO</el-tag><el-tag v-if="row.hasPassword" type="info" size="small">密码</el-tag></div><span v-if="row.linuxdoBound" :title="'Linux DO ID：'+row.linuxdoId">{{row.linuxdoUsername}}</span><small v-if="row.linuxdoBound">ID：{{row.linuxdoId}}</small></div></template>
      </el-table-column>
      <el-table-column label="账号状态" width="95"><template #default="{row}"><el-tag :type="row.enabled?'success':'info'">{{row.enabled?'正常':'已冻结'}}</el-tag></template></el-table-column>
      <el-table-column label="18+ 审批" width="110"><template #default="{row}"><el-tag :type="row.adultStatus==='approved'?'success':row.adultStatus==='pending'?'warning':'info'">{{adultLabels[row.adultStatus] || '未申请'}}</el-tag></template></el-table-column>
      <el-table-column label="注册信息" min-width="195"><template #default="{row}"><div class="time-cell"><span>{{date(row.createdAt)}}</span><small>{{row.registrationIP || '历史注册 IP 未记录'}}</small></div></template></el-table-column>
      <el-table-column label="最近登录" min-width="195"><template #default="{row}"><div class="time-cell"><span>{{date(row.lastLoginAt)}}</span><small>{{row.lastLoginIP || '尚无记录'}}</small></div></template></el-table-column>
      <el-table-column prop="loginCount" label="登录次数" width="90" align="right"/>
      <el-table-column label="操作" width="170" :fixed="wide?'right':false">
        <template #default="{row}">
          <el-button link type="primary" @click="open(row)">详情</el-button>
          <el-button v-if="row.adultStatus==='pending' && row.enabled" link type="success" @click="review(row,'approved')">批准</el-button>
          <el-dropdown trigger="click" @command="command=>act(command,row)"><el-button link>更多</el-button><template #dropdown><el-dropdown-menu>
            <el-dropdown-item v-if="row.adultStatus==='pending'" command="reject">拒绝 18+ 申请</el-dropdown-item>
            <el-dropdown-item v-if="row.adultStatus==='approved'" command="revoke">撤销 18+ 权限</el-dropdown-item>
            <el-dropdown-item command="toggle">{{row.enabled?'冻结账号':'解冻账号'}}</el-dropdown-item>
            <el-dropdown-item command="password">重置密码</el-dropdown-item>
          </el-dropdown-menu></template></el-dropdown>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="total" :page-sizes="[20,50,100]" :layout="wide?'total, sizes, prev, pager, next, jumper':'total, prev, pager, next'" @current-change="load" @size-change="search"/>
    <el-drawer :model-value="!!detail" title="用户详情" :size="wide?'760px':'100%'" @close="closeDetail">
      <template v-if="detail">
        <div class="detail-heading"><strong>{{detail.name || detail.username}}</strong><el-tag :type="detail.enabled?'success':'info'">{{detail.enabled?'正常':'已冻结'}}</el-tag></div>
        <el-tabs v-model="detailTab" @tab-change="value=>{if(value==='logins')loadLogins()}">
          <el-tab-pane name="profile" label="账号与审核">
            <el-descriptions :column="wide?2:1" border>
              <el-descriptions-item label="用户 ID" :span="2">{{detail.id}}</el-descriptions-item>
              <el-descriptions-item label="用户名">{{detail.username}}</el-descriptions-item><el-descriptions-item label="显示名称">{{detail.name}}</el-descriptions-item>
              <el-descriptions-item label="Linux DO 用户">{{detail.linuxdoUsername || '未绑定'}}</el-descriptions-item><el-descriptions-item label="Linux DO ID">{{detail.linuxdoId || '—'}}</el-descriptions-item>
              <el-descriptions-item label="创建时间">{{date(detail.createdAt)}}</el-descriptions-item><el-descriptions-item label="注册 IP">{{detail.registrationIP || '历史未记录'}}</el-descriptions-item>
              <el-descriptions-item label="最近登录">{{date(detail.lastLoginAt)}}</el-descriptions-item><el-descriptions-item label="最近登录 IP">{{detail.lastLoginIP || '—'}}</el-descriptions-item>
              <el-descriptions-item label="登录次数">{{detail.loginCount}}</el-descriptions-item><el-descriptions-item label="18+ 审批">{{adultLabels[detail.adultStatus]}}</el-descriptions-item>
              <el-descriptions-item label="申请时间">{{date(detail.adultRequestedAt)}}</el-descriptions-item><el-descriptions-item label="审核时间">{{date(detail.adultReviewedAt)}}</el-descriptions-item>
              <el-descriptions-item label="审核人 ID">{{detail.adultReviewedBy || '—'}}</el-descriptions-item><el-descriptions-item label="审核说明">{{detail.adultReviewNote || '—'}}</el-descriptions-item>
            </el-descriptions>
            <div class="detail-actions"><el-button v-if="detail.adultStatus==='pending' && detail.enabled" type="success" @click="review(detail,'approved')">批准 18+ 申请</el-button><el-button v-if="detail.adultStatus==='pending'" @click="review(detail,'rejected')">拒绝申请</el-button><el-button v-if="detail.adultStatus==='approved'" type="danger" plain @click="review(detail,'none')">撤销 18+ 权限</el-button></div>
          </el-tab-pane>
          <el-tab-pane name="logins" label="登录记录">
            <p class="history-note">记录功能上线后的成功登录；历史 IP 不补造。时间为北京时间。</p>
            <p v-if="historyError" role="alert" class="error">{{historyError}} <el-button link @click="loadLogins">重试</el-button></p>
            <el-table :data="logins" v-loading="historyLoading" row-key="id">
              <el-table-column label="登录时间" min-width="180"><template #default="{row}">{{date(row.createdAt)}}</template></el-table-column>
              <el-table-column prop="ip" label="IP" min-width="160" show-overflow-tooltip/>
              <el-table-column label="方式" width="100"><template #default="{row}">{{row.method==='linuxdo'?'Linux DO':'密码'}}</template></el-table-column>
              <el-table-column prop="userAgent" label="浏览器 / 设备" min-width="180" show-overflow-tooltip/>
            </el-table>
            <el-pagination v-model:current-page="loginPage" :total="loginTotal" :page-size="20" layout="total, prev, pager, next" @current-change="loadLogins"/>
          </el-tab-pane>
        </el-tabs>
      </template>
    </el-drawer>
  </div>
</template>
<script setup>
import {computed,onMounted,onBeforeUnmount,ref} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {api} from '@/api/posewear'

const rows=ref([]),query=ref(''),adultStatus=ref(''),status=ref(''),loginType=ref(''),ip=ref(''),createdRange=ref(null),sort=ref('createdAt')
const page=ref(1),pageSize=ref(20),total=ref(0),loading=ref(false),error=ref(''),advanced=ref(false)
const detail=ref(null),detailTab=ref('profile'),logins=ref([]),loginPage=ref(1),loginTotal=ref(0),historyLoading=ref(false),historyError=ref('')
const width=ref(window.innerWidth),height=ref(window.innerHeight),wide=computed(()=>width.value>=1024),tableHeight=computed(()=>Math.max(280,height.value-(advanced.value?360:280)))
const adultLabels={none:'未申请',pending:'待审批',approved:'已批准',rejected:'已拒绝'}
const clock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
let epoch=0,historyEpoch=0
function date(value){if(!value||String(value).startsWith('0001-'))return '—';const instant=new Date(value);return Number.isNaN(instant.getTime())?'—':clock.format(instant).replaceAll('/','-')}
function resize(){width.value=innerWidth;height.value=innerHeight}
async function load(){
  const turn=++epoch;loading.value=true;error.value=''
  try{
    const data=await api('/members','get',undefined,{q:query.value,page:page.value,pageSize:pageSize.value,adultStatus:adultStatus.value,status:status.value,loginType:loginType.value,ip:ip.value.trim(),sort:sort.value,createdFrom:createdRange.value?.[0]||'',createdTo:createdRange.value?.[1]||''})
    if(turn!==epoch)return
    rows.value=data.list;total.value=data.total
    if(detail.value){const updated=data.list.find(row=>row.id===detail.value.id);if(updated)detail.value=updated}
  }catch(failure){if(turn===epoch)error.value=failure.message}finally{if(turn===epoch)loading.value=false}
}
function search(){page.value=1;return load()}
function clear(){query.value=adultStatus.value=status.value=loginType.value=ip.value='';createdRange.value=null;sort.value='createdAt';return search()}
function open(row){detail.value=row;detailTab.value='profile';loginPage.value=1;logins.value=[];historyError.value='';historyEpoch++}
function closeDetail(){detail.value=null;historyEpoch++;historyLoading.value=false}
async function loadLogins(){
  const id=detail.value?.id;if(!id)return
  const turn=++historyEpoch;historyLoading.value=true;historyError.value=''
  try{const data=await api('/members/'+encodeURIComponent(id)+'/logins','get',undefined,{page:loginPage.value,pageSize:20});if(turn!==historyEpoch||detail.value?.id!==id)return;logins.value=data.list;loginTotal.value=data.total}
  catch(failure){if(turn===historyEpoch)historyError.value=failure.message}
  finally{if(turn===historyEpoch)historyLoading.value=false}
}
async function perform(run){
  try{await run()}catch(failure){if(failure!=='cancel'&&failure!=='close')ElMessage.error(failure.message||String(failure))}
}
async function review(row,adultAccess){return perform(async()=>{
  const text=adultAccess==='approved'?'批准该用户的 18+ 查看和使用权限。':adultAccess==='rejected'?'拒绝本次申请。':'撤销后将立即禁止访问受限素材。'
  const {value}=await ElMessageBox.prompt(text+' 可填写审核说明。','18+ 权限审核：'+(row.name||row.username),{inputValidator:value=>(value||'').length<=500||'最多500字'})
  await api('/members/'+row.id,'put',{adultAccess,reviewNote:value||''});ElMessage.success('审核已保存');await load()
})}
function act(command,row){return perform(async()=>{
  if(command==='reject')return review(row,'rejected')
  if(command==='revoke')return review(row,'none')
  if(command==='toggle'){await ElMessageBox.confirm('更改状态将撤销该用户的所有登录会话。','确认更改');await api('/members/'+row.id,'put',{enabled:!row.enabled});await load();return}
  const {value}=await ElMessageBox.prompt('输入 8–128 位新密码，保存后将撤销全部登录会话。','重置 '+(row.name||row.username)+' 的密码',{inputType:'password',inputValidator:value=>value?.length>=8&&value.length<=128||'密码长度无效'})
  await api('/members/'+row.id+'/password','post',{password:value});ElMessage.success('密码已重置')
})}
onMounted(()=>{addEventListener('resize',resize);load()})
onBeforeUnmount(()=>{epoch++;historyEpoch++;removeEventListener('resize',resize)})
</script>
<style scoped>
.members-page{min-width:0}.tools{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}.tools>.el-input{width:320px;max-width:100%}.tools>.el-select{width:145px}.advanced{display:flex;flex-wrap:wrap;gap:12px 16px;padding:14px;background:var(--el-fill-color-light);border:1px solid var(--el-border-color-lighter);border-radius:6px;margin-bottom:12px}.advanced label{display:grid;gap:6px;font-size:12px;min-width:0}.advanced .el-select{width:160px}.advanced .el-input{width:230px}.list-note{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;color:var(--el-text-color-secondary);font-size:12px;margin:12px 0}.user-cell,.identity-cell,.time-cell{display:grid;gap:3px;min-width:0}.user-cell strong,.user-cell span,.user-cell small,.identity-cell span,.identity-cell small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.user-cell small,.time-cell small,.identity-cell small{color:var(--el-text-color-secondary);font-size:12px}.identity-cell .el-tag+.el-tag{margin-left:5px}.el-pagination{margin-top:16px;justify-content:flex-end;max-width:100%;flex-wrap:wrap;gap:6px}.el-dropdown{margin-left:10px;vertical-align:middle}.error{color:var(--el-color-danger);overflow-wrap:anywhere}.detail-heading{display:flex;align-items:center;gap:12px;margin-bottom:16px}.detail-heading strong{font-size:18px;overflow-wrap:anywhere}.detail-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}.history-note{font-size:12px;color:var(--el-text-color-secondary);margin:0 0 16px}:deep(.el-descriptions__content){overflow-wrap:anywhere;word-break:break-word}
@media(max-width:600px){.tools>.el-input{width:100%}.tools>.el-select{flex:1;min-width:120px}.advanced label{width:100%}.advanced :deep(.el-date-editor),.advanced .el-input,.advanced .el-select{width:100%;max-width:100%}.el-pagination{justify-content:center}.list-note{font-size:11px}}
</style>
