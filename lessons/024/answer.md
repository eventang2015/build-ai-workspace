# 个人项目的框架自测

保留原工具契约，先列出“外部消息、程序操作、交付检查”三列。只把第一列和调用的编排交给框架。把同一个越界参数喂给两条路径，业务读取计数都应为零。

若框架适配器接受了额外字段，确认校验顺序。原始动作先过应用校验，不能先删掉多余字段再让宿主误以为请求合法。让服务返回一个永久错误，检查框架是否把异常当成一条新观察又问了一轮。

## 对照转换

```js
export function bridge(state,result,observe,Stopped) {
  const reason = observe(state,result)
  if (reason) throw new Stopped(reason)
  return JSON.stringify(result)
}
```

观察函数接的是结果对象。序列化晚于观察，模型侧的消息不负责补写宿主遗漏的状态。只留 data 会丢掉业务调度 callId、请求动作和结果状态。
