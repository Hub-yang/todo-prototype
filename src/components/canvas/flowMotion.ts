import type { InjectionKey, Ref } from 'vue'

export const motionKey: InjectionKey<Readonly<Ref<number>>> = Symbol('edge-progress')
