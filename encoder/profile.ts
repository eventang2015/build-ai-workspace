import { createHash } from 'node:crypto'
import card from './model.json' with {type:'json'}
import manifest from './package.json' with {type:'json'}

export const settings = {card,transformers:manifest.dependencies['@huggingface/transformers'],
  dtype:'q8',pooling:'cls',normalize:true,dimensions:512,metric:'cosine',strategy:'line',prefix:''} as const
export const fingerprint = createHash('sha256').update(JSON.stringify(settings)).digest('hex')
