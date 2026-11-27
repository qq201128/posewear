import service from '@/utils/request'

export async function api(url, method = 'get', data, params) {
  const result = await service({url, method, data, params})
  if (result.code !== 0) throw new Error(result.msg || '操作失败')
  return result.data
}
