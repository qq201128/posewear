<template>
  <div class="gva-table-box">
    <div class="tools"><el-input v-model="query" placeholder="搜索用户名" clearable @keyup.enter="load"/><el-button @click="load">搜索</el-button></div>
    <el-table :data="rows" v-loading="loading"><el-table-column prop="username" label="用户名" min-width="150"/><el-table-column prop="name" label="显示名称" min-width="150"/><el-table-column prop="createdAt" label="注册时间" min-width="200" show-overflow-tooltip/><el-table-column label="状态" width="100"><template #default="{row}"><el-tag :type="row.enabled?'success':'info'">{{row.enabled?'正常':'已冻结'}}</el-tag></template></el-table-column><el-table-column label="操作" min-width="180"><template #default="{row}"><el-button link @click="toggle(row)">{{row.enabled?'冻结':'解冻'}}</el-button><el-button link @click="reset(row)">重置密码</el-button></template></el-table-column></el-table>
    <el-pagination v-model:current-page="page" :total="total" :page-size="20" layout="total, prev, pager, next" @current-change="load"/>
  </div>
</template>
<script setup>
import {onMounted,ref} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {api} from '@/api/posewear'
const rows=ref([]),query=ref(''),page=ref(1),total=ref(0),loading=ref(false)
async function load(){loading.value=true;try{const data=await api('/members','get',undefined,{q:query.value,page:page.value});rows.value=data.list;total.value=data.total}finally{loading.value=false}}
async function toggle(row){await ElMessageBox.confirm('更改状态将撤销该用户的所有登录会话。','确认更改');await api('/members/'+row.id,'put',{enabled:!row.enabled});await load()}
async function reset(row){const {value}=await ElMessageBox.prompt('输入 8–128 位新密码，保存后将撤销全部登录会话。','重置 '+row.username+' 的密码',{inputType:'password',inputValidator:v=>v?.length>=8&&v.length<=128||'密码长度无效'});await api('/members/'+row.id+'/password','post',{password:value});ElMessage.success('密码已重置')}
onMounted(load)
</script>
<style scoped>.tools{display:flex;gap:12px;margin-bottom:18px;max-width:500px}.el-pagination{margin-top:18px;justify-content:flex-end}</style>
