<template>
  <div class="gva-table-box">
    <el-alert title="用户素材仅供所有者使用。用户移除后后台仍保留，禁用后用户无法读取图片或用于生成。" type="info" :closable="false"/>
    <form class="toolbar" @submit.prevent="search">
      <el-input v-model="ownerId" placeholder="用户 ID" aria-label="用户 ID" clearable/>
      <el-select v-model="type" placeholder="所有类型" clearable aria-label="素材类型"><el-option label="人物" value="portrait"/><el-option label="服装" value="costume"/><el-option label="姿势" value="pose"/></el-select>
      <el-select v-model="state" placeholder="所有状态" clearable aria-label="素材状态"><el-option label="正常" value="active"/><el-option label="已移除" value="removed"/><el-option label="已禁用" value="disabled"/></el-select>
      <el-input v-model="q" placeholder="搜索编号、名称或描述" clearable/>
      <el-button native-type="submit" type="primary">搜索</el-button>
    </form>
    <p v-if="error" role="alert" class="error">{{error}}</p>
    <el-table :data="rows" v-loading="loading" row-key="id">
      <el-table-column label="预览" width="90"><template #default="{row}"><el-image v-if="previews[row.id]" :src="previews[row.id]" fit="contain" style="width:56px;height:64px"/><span v-else>加载中</span></template></el-table-column>
      <el-table-column label="用户" min-width="160" show-overflow-tooltip><template #default="{row}">{{row.username || row.ownerId}}</template></el-table-column>
      <el-table-column label="名称" min-width="180" show-overflow-tooltip><template #default="{row}">{{row.payload.ti}}</template></el-table-column>
      <el-table-column label="类型" width="80"><template #default="{row}">{{({portrait:'人物',costume:'服装',pose:'姿势'})[row.type]}}</template></el-table-column>
      <el-table-column label="状态" width="140"><template #default="{row}"><el-tag v-if="row.removedAt" type="info">已移除</el-tag><el-tag v-if="row.disabled" type="danger">已禁用</el-tag><el-tag v-if="!row.removedAt&&!row.disabled" type="success">正常</el-tag></template></el-table-column>
      <el-table-column label="操作" width="240"><template #default="{row}"><el-button link @click="detail=row">资料</el-button><el-button link @click="download(row)">下载原图</el-button><el-button link :type="row.disabled?'primary':'danger'" @click="toggle(row)">{{row.disabled?'解除禁用':'禁用'}}</el-button></template></el-table-column>
    </el-table>
    <el-pagination v-model:current-page="page" :total="total" :page-size="20" layout="total, prev, pager, next" @current-change="load"/>
    <el-dialog :model-value="!!detail" title="用户素材资料" width="min(760px,95vw)" @close="detail=null">
      <el-descriptions v-if="detail" :column="1" border><el-descriptions-item label="用户 ID">{{detail.ownerId}}</el-descriptions-item><el-descriptions-item label="创建时间">{{detail.createdAt}}</el-descriptions-item><el-descriptions-item v-for="(value,key) in detail.payload" :key="key" :label="key">{{value}}</el-descriptions-item></el-descriptions>
    </el-dialog>
  </div>
</template>
<script setup>
import {onMounted,onBeforeUnmount,ref} from 'vue'
import {ElMessage,ElMessageBox} from 'element-plus'
import {api} from '@/api/posewear'
import service from '@/utils/request'
const ownerId=ref(''),type=ref(''),state=ref(''),q=ref(''),page=ref(1),total=ref(0),rows=ref([]),loading=ref(false),error=ref(''),detail=ref(null),previews=ref({})
let epoch=0,controller=new AbortController()
function clearPreviews(){for(const url of Object.values(previews.value))URL.revokeObjectURL(url);previews.value={}}
async function binary(row,tier,signal){const response=await service({url:'/user-materials/'+row.id+'/media/'+tier,responseType:'blob',donNotShowLoading:true,signal});if(!(response?.data instanceof Blob)||!response.data.type.startsWith('image/'))throw Error('图片读取失败');return response.data}
async function load(){
  const turn=++epoch;controller.abort();controller=new AbortController();const signal=controller.signal
  clearPreviews();loading.value=true;error.value=''
  try{
    const result=await api('/user-materials','get',undefined,{ownerId:ownerId.value,type:type.value,state:state.value,q:q.value,page:page.value})
    if(turn!==epoch)return
    rows.value=result.list;total.value=result.total
    for(const row of rows.value){const blob=await binary(row,'t',signal);if(turn!==epoch)return;previews.value[row.id]=URL.createObjectURL(blob)}
  }catch(failure){if(turn===epoch&&!signal.aborted)error.value=failure.message}finally{if(turn===epoch)loading.value=false}
}
function search(){page.value=1;load()}
async function toggle(row){
  try{await ElMessageBox.confirm(row.disabled?'解除禁用后，未被移除的素材可由本人继续使用。':'禁用后用户将无法读取或使用此素材。',row.disabled?'解除禁用':'禁用素材');await api('/user-materials/'+row.id+'/status','put',{revision:row.revision,disabled:!row.disabled});await load()}
  catch(failure){if(failure!=='cancel'&&failure!=='close')ElMessage.error(failure.message||String(failure))}
}
async function download(row){
  try{const blob=await binary(row,'o',controller.signal);const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=row.payload.id+({ 'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'}[blob.type]||'');link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(failure){ElMessage.error(failure.message)}
}
onMounted(load)
onBeforeUnmount(()=>{epoch++;controller.abort();clearPreviews()})
</script>
<style scoped>
.toolbar{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}.toolbar .el-input{flex:1;min-width:160px}.toolbar .el-select{width:130px}.el-pagination{margin-top:18px;justify-content:end}.error{color:var(--el-color-danger)}:deep(.el-descriptions__content){overflow-wrap:anywhere;word-break:break-word}
</style>
