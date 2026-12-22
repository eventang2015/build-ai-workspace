import { checkFiles } from './resources.mjs'
import { localRuntime, session } from './runtime.mjs'
import card from './reranker.json' with {type:'json'}

export async function openReranker() {
  const bytes = await checkFiles(false,'reranker')
  const {AutoTokenizer,AutoModelForSequenceClassification} = await localRuntime()
  const tokenizer = await AutoTokenizer.from_pretrained(card.repo,{local_files_only:true})
  const model = await AutoModelForSequenceClassification.from_pretrained(card.repo,session())
  return {
    bytes,
    async score(query,text) {
      const inputs = tokenizer(query,{text_pair:text,truncation:false})
      if (inputs.input_ids.dims[1]>512) throw Error('问题和片段合计超限')
      const {logits} = await model(inputs)
      if (logits.data.length!==1 || !Number.isFinite(logits.data[0])) throw Error('重排输出无效')
      return logits.data[0]
    },
    close:()=>model.dispose()
  }
}
