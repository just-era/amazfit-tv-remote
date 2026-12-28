import { BaseApp } from '@zeppos/zml/base-app'

App(
  BaseApp({
    globalData: {},
    onCreate() {
      console.log('Amazfit TV Remote app created')
    },
    onDestroy() {
      console.log('Amazfit TV Remote app destroyed')
    }
  })
)
