<template>
  <div class="gva-table-box">
    <div class="tools"><el-input v-model="query" placeholder="搜索用户名" clearable @keyup.enter="load"/><el-select v-model="adultStatus" placeholder="18+审批状态" clearable @change="page=1;load()"><el-option v-for="(label,value) in adultLabels" :key="value" :label="label" :value="value"/></el-select><el-button @click="load">搜索</el-button></div>
    <el-table :data="rows" v-loading="loading"><el-table-column prop="username" label="用户名" min-width="150"/><el-table-column prop="name" label="显示名称" min-width="150"/><el-table-column prop="createdAt" label="注册时间" min-width="200" show-overflow-tooltip/><el-table-column label="状态" width="100"><template #default="{row}"><el-tag :type="row.enabled?'success':'info'">{{row.enabled?'正常':'已冻结'}}</el-tag></template></el-table-column><el-table-column label="操作" min-width="180"><template #default="{row}"><el-button link @click="toggle(row)">{{row.enabled?'冻结':'解冻'}}</el-button><el-button link @click="reset(row)">重置密码</el-button></template></el-table-column></el-table>
    <el-table :data="rows" v-loading="loading" class="adult-reviews">
      <el-table-column prop="username" label="18+ 权限审核" min-width="140"/>
      <el-table-column label="申请状态" width="110"><template #default="{row}"><el-tag :type="row.adultStatus==='approved'?'success':row.adultStatus==='pending'?'warning':'info'">{{adultLabels[row.adultStatus] || '未申请'}}</el-tag></template></el-table-column>
      <el-table-column prop="adultRequestedAt" label="申请时间" min-width="180" show-overflow-tooltip/>
      <el-table-column prop="adultReviewedAt" label="审核时间" min-width="180" show-overflow-tooltip/>
      <el-table-column prop="adultReviewNote" label="审核说明" min-width="140" show-overflow-tooltip/>
      <el-table-column label="审核操作" min-width="160"><template #default="{row}"><el-button v-if="row.adultStatus==='pending' && row.enabled" link type="success" @click="review(row,'approved')">批准</el-button><el-button v-if="row.adultStatus==='pending'" link type="danger" @click="review(row,'rejected')">拒绝</el-button><el-button v-if="row.adultStatus==='approved'" link type="danger" @click="review(row,'none')">撤销权限</el-button></template></el-table-column>
    </el-table>
    <el-pagination v-model:current-page="page" :total="total" :page-size="20" layout="total, prev, pager, next" @current-change="load"/>
  </div>
</template>
<script setup>
import {onMounted,ref} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {api} from '@/api/posewear'
const rows=ref([]),query=ref(''),adultStatus=ref(''),page=ref(1),total=ref(0),loading=ref(false)
const adultLabels={none:'未申请',pending:'待审批',approved:'已批准',rejected:'已拒绝'}
async function review(row,adultAccess){const {value}=await ElMessageBox.prompt((adultAccess==='approved'?'确认批准该成年用户的18+查看和使用权限。':adultAccess==='rejected'?'拒绝申请。':'撤销后将立即禁止访问受限素材。')+' 可填写审核说明。','18+ 权限审核：'+row.username,{inputValidator:v=>(v||'').length<=500||'最多500字'});await api('/members/'+row.id,'put',{adultAccess,reviewNote:value||''});ElMessage.success('审核已保存');await load()}
async function load(){loading.value=true;try{const data=await api('/members','get',undefined,{q:query.value,page:page.value,adultStatus:adultStatus.value});rows.value=data.list;total.value=data.total}finally{loading.value=false}}
async function toggle(row){await ElMessageBox.confirm('更改状态将撤销该用户的所有登录会话。','确认更改');await api('/members/'+row.id,'put',{enabled:!row.enabled});await load()}
async function reset(row){const {value}=await ElMessageBox.prompt('输入 8–128 位新密码，保存后将撤销全部登录会话。','重置 '+row.username+' 的密码',{inputType:'password',inputValidator:v=>v?.length>=8&&v.length<=128||'密码长度无效'});await api('/members/'+row.id+'/password','post',{password:value});ElMessage.success('密码已重置')}
onMounted(load)
</script>
<style scoped>.tools{display:flex;gap:12px;margin-bottom:18px;max-width:500px}.el-pagination{margin-top:18px;justify-content:flex-end}</style>
