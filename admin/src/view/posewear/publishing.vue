<template>
  <div class="gva-table-box">
    <div class="tools"><div><h2>发布记录</h2><p>发布会冻结当前草稿。构建和校验成功后切换版本，失败保留当前线上版本。</p></div><el-button type="primary" :loading="submitting" @click="publish">发布当前草稿</el-button></div>
    <el-table :data="jobs" row-key="id"><el-table-column prop="createdAt" label="创建时间" min-width="190" show-overflow-tooltip/><el-table-column prop="version" label="版本" min-width="210" show-overflow-tooltip/><el-table-column prop="status" label="状态" width="120"/><el-table-column prop="error" label="错误" min-width="240" show-overflow-tooltip/><el-table-column label="操作" width="150"><template #default="{row}"><el-button v-if="row.status==='failed'" link @click="retry(row)">重试</el-button><el-button v-if="row.status==='succeeded'" link @click="rollback(row)">回滚到此版本</el-button></template></el-table-column></el-table>
  </div>
</template>
<script setup>
import {onMounted,onUnmounted,ref} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {api} from '@/api/posewear'
const jobs=ref([]),submitting=ref(false)
let timer
async function load(){const data=await api('/publish/jobs');jobs.value=data.list}
async function publish(){await ElMessageBox.confirm('确认发布当前全部素材草稿？','发布版本');submitting.value=true;try{await api('/publish/jobs','post',{});ElMessage.success('发布任务已创建');await load()}finally{submitting.value=false}}
async function retry(row){await api('/publish/jobs/'+row.id+'/retry','post',{});await load()}
async function rollback(row){await ElMessageBox.confirm('确认回滚到 '+row.version+'？后台草稿不会被覆盖。','回滚版本');await api('/publish/rollback/'+row.version,'post',{});await load()}
onMounted(async()=>{await load();timer=setInterval(load,5000)})
onUnmounted(()=>clearInterval(timer))
</script>
<style scoped>.tools{display:flex;justify-content:space-between;gap:16px;align-items:center;margin-bottom:24px;flex-wrap:wrap}h2{margin:0 0 8px;font-size:20px}p{margin:0;color:var(--el-text-color-secondary)}</style>
