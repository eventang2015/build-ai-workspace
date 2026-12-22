import { checkFiles, root } from './resources.mjs'
import { settings, fingerprint } from './profile.ts'

export async function openEncoder() {
  const bytes = await checkFiles()
  const {env,pipeline} = await import('@huggingface/transformers')
  if (env.version!==settings.transformers) throw Error('Transformers.js 版本与指纹不符')
  env.allowRemoteModels = false
  env.allowLocalModels = true
  env.useFSCache = false
  env.localModelPath = root
  const extractor = await pipeline('feature-extraction',settings.card.repo,{
    local_files_only:true,device:'cpu',dtype:settings.dtype,
    session_options:{intraOpNumThreads:4,interOpNumThreads:1,executionMode:'sequential'}
  })
  return {
    bytes,
    async encode(text) {
      if (!text.trim()) throw Error('不能编码空文本')
      const inputs = extractor.tokenizer(text,{truncation:false})
      if (inputs.input_ids.dims[1] > 512) throw Error('编码超过 512 个位置，请先分段')
      const output = await extractor(text,{pooling:settings.pooling,normalize:settings.normalize})
      if (output.dims.join(',')!=='1,512') throw Error('编码输出维度错误')
      return {model:fingerprint,values:Float32Array.from(output.data)}
    },
    close:() => extractor.dispose()
  }
}
