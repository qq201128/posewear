<template>
  <div class="gva-table-box">
    <div class="toolbar">
      <el-select v-model="library" aria-label="素材库" @change="resetPage">
        <el-option v-for="lib in libraries" :key="lib.ID" :label="lib.Label" :value="lib.ID"/>
      </el-select>
      <el-input v-model="query" clearable placeholder="搜索编号、标题、分类或标签" @keyup.enter="resetPage"/>
      <el-button @click="resetPage">搜索</el-button>
      <el-button type="primary" @click="edit()">添加素材</el-button>
    </div>
    <el-table :data="rows" v-loading="loading" row-key="id">
      <el-table-column label="预览" width="90"><template #default="{row}"><el-image :src="preview(row.payload)" fit="contain" style="width:56px;height:64px" referrerpolicy="no-referrer"/></template></el-table-column>
      <el-table-column prop="catalogId" label="素材编号" min-width="160" show-overflow-tooltip/>
      <el-table-column label="标题" min-width="180" show-overflow-tooltip><template #default="{row}">{{row.payload.ti || row.payload.zh}}</template></el-table-column>
      <el-table-column label="分类" min-width="110" show-overflow-tooltip><template #default="{row}">{{row.payload.cat || row.payload.sec}}</template></el-table-column>
      <el-table-column label="状态" width="100"><template #default="{row}"><el-tag :type="row.visible ? 'success' : 'info'">{{row.visible ? '上架' : '下架'}}</el-tag></template></el-table-column>
      <el-table-column label="操作" width="100"><template #default="{row}"><el-button link type="primary" @click="edit(row)">编辑</el-button></template></el-table-column>
    </el-table>
    <el-pagination v-model:current-page="page" :total="total" :page-size="20" layout="total, prev, pager, next" @current-change="load"/>
    <el-dialog v-model="opened" title="素材编辑" width="min(960px,95vw)" destroy-on-close>
      <el-alert title="保存只更新草稿；请在「发布与回滚」页面发布后对外生效。" type="info" :closable="false"/>
      <el-form label-position="top" v-if="draft">
        <div class="fields">
          <el-form-item label="素材编号"><el-input v-model="draft.payload.id" :disabled="!!draft.id"/></el-form-item>
          <el-form-item label="标题"><el-input v-model="draft.payload.ti"/></el-form-item>
          <el-form-item label="分类"><el-input v-model="draft.payload.cat"/></el-form-item>
          <el-form-item label="标签 / 关键词"><el-input v-model="draft.payload.kw"/></el-form-item>
          <el-form-item label="排序"><el-input-number v-model="draft.position" :min="0"/></el-form-item>
          <el-form-item label="状态"><el-switch v-model="draft.visible" active-text="上架" inactive-text="下架"/></el-form-item>
        </div>
        <el-form-item v-for="field in ['zh','en','ja']" :key="field" :label="{zh:'中文描述',en:'英文描述',ja:'日文描述'}[field]"><el-input v-model="draft.payload[field]" type="textarea" :rows="2"/></el-form-item>
        <div class="fields"><el-form-item label="来源网址"><el-input v-model="draft.payload.site"/></el-form-item><el-form-item label="作者 / 署名"><el-input v-model="draft.payload.credit"/></el-form-item><el-form-item label="许可说明"><el-input v-model="draft.payload.license"/></el-form-item></div>
        <el-checkbox :model-value="!!draft.payload.a" @change="v => draft.payload.a = v ? 1 : 0">成人向素材</el-checkbox>
        <el-divider content-position="left">图片与视角</el-divider>
        <div v-for="(view,index) in views" :key="index" class="view-row">
          <el-input v-if="draft.payload.angles" v-model="view.zh" placeholder="视角名称" :disabled="index < existingAngles"/>
          <el-input v-if="draft.payload.angles" v-model="view.en" placeholder="View name" :disabled="index < existingAngles"/>
          <el-input v-for="tier in ['t','m','i','o']" :key="tier" v-model="view[tier]" :placeholder="tier + ' 图片地址'"/>
          <el-upload :show-file-list="false" accept="image/png,image/jpeg,image/webp" :http-request="options => upload(options,view)"><el-button :disabled="!!draft.payload.ext">上传自有图片</el-button></el-upload>
        </div>
        <el-button v-if="draft.payload.angles" @click="draft.payload.angles.push({zh:'新视角',en:'new view',t:'',i:'',o:''})">添加视角</el-button>
        <el-collapse><el-collapse-item title="其他原始字段（保留各素材库特有信息）"><el-input v-model="extra" type="textarea" :rows="10" spellcheck="false"/></el-collapse-item></el-collapse>
      </el-form>
      <template #footer><el-button @click="opened=false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存草稿</el-button></template>
    </el-dialog>
  </div>
</template>
<script setup>
import {computed,onMounted,ref,toRaw} from 'vue'
import {ElMessage} from 'element-plus'
import {api} from '@/api/posewear'
const libraries=ref([]), library=ref('pose'),query=ref(''),rows=ref([]),total=ref(0),page=ref(1),loading=ref(false),saving=ref(false),opened=ref(false),draft=ref(null),extra=ref('{}'),existingAngles=ref(0)
const assetHost=import.meta.env.VITE_POSEWEAR_ASSET_HOST || 'https://pwimg.0vo.pro'
const known=new Set(['id','ti','cat','kw','zh','en','ja','site','credit','license','a','t','m','i','o','angles'])
const views=computed(()=>draft.value?.payload.angles || (draft.value ? [draft.value.payload] : []))
function preview(item){const view=item.angles?.[0]||item;const path=view.t||view.i||view.m||'';if(!path)return '';if(/^https?:/.test(path)||path.startsWith('/'))return path;return view.t?assetHost+'/'+path:'/'+path}
async function load(){loading.value=true;try{const result=await api('/materials','get',undefined,{library:library.value,q:query.value,page:page.value});rows.value=result.list;total.value=result.total}finally{loading.value=false}}
function resetPage(){page.value=1;return load()}
function edit(row){
  draft.value=row?structuredClone(toRaw(row)):{library:library.value,position:total.value,visible:true,revision:0,payload:{id:'',ti:'',zh:'',en:'',cat:'',t:'',m:'',i:'',o:''}}
  existingAngles.value=draft.value.payload.angles?.length||0
  extra.value=JSON.stringify(Object.fromEntries(Object.entries(draft.value.payload).filter(([key])=>!known.has(key))),null,2);opened.value=true
}
async function save(){
  let extras
  try{extras=JSON.parse(extra.value);if(!extras||Array.isArray(extras)||typeof extras!=='object')throw Error('字段必须是 JSON 对象')}catch(error){ElMessage.error(error.message);return}
  saving.value=true
  try{const {id,...input}=draft.value;const fields=Object.fromEntries(Object.entries(draft.value.payload).filter(([key])=>known.has(key)));input.payload={...extras,...fields};await api(id?'/materials/'+id:'/materials',id?'put':'post',input);opened.value=false;ElMessage.success('草稿已保存，发布后生效');await load()}finally{saving.value=false}
}
async function upload(options,view){const form=new FormData();form.set('image',options.file);try{Object.assign(view,await api('/media?library='+library.value,'post',form));options.onSuccess({});ElMessage.success('图片已上传')}catch(error){options.onError(error);ElMessage.error(error.message)}}
onMounted(async()=>{libraries.value=await api('/catalogs');await load()})
</script>
<style scoped>
.toolbar{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:18px}.toolbar .el-select{width:170px}.toolbar .el-input{flex:1;min-width:180px}.fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 18px}.view-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:16px 0;border-bottom:1px solid var(--el-border-color)}.el-pagination{margin-top:18px;justify-content:flex-end}.el-alert{margin-bottom:18px}@media(max-width:700px){.fields,.view-row{grid-template-columns:1fr}}
</style>
