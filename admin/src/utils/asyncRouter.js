// Only deployed administration screens enter the production bundle.
const viewModules = import.meta.glob([
  '../view/layout/**/*.vue',
  '../view/error/**/*.vue',
  '../view/person/**/*.vue',
  '../view/routerHolder.vue',
  '../view/posewear/**/*.vue',
  '../view/superAdmin/**/*.vue'
])

export const asyncRouterHandle = (asyncRouter) => {
  asyncRouter.forEach((item) => {
    if (item.component && typeof item.component === 'string') {
      item.meta.path = '/src/' + item.component
      if (item.component.split('/')[0] === 'view') {
        item.component = dynamicImport(viewModules, item.component)
      } else {
        throw new Error('未开放的后台组件：' + item.component)
      }
    }
    if (item.children) {
      asyncRouterHandle(item.children)
    }
  })
}

function dynamicImport(dynamicViewsModules, component) {
  const keys = Object.keys(dynamicViewsModules)
  const matchKeys = keys.filter((key) => {
    const k = key.replace('../', '')
    return k === component
  })
  const matchKey = matchKeys[0]
  if (!matchKey) throw new Error('未开放的后台组件：' + component)
  return dynamicViewsModules[matchKey]
}
