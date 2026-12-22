import '../framework/offline.ts'
import { Annotation,StateGraph,START,END } from '@langchain/langgraph'
import { initial,route,type State,type Input,type steps } from './steps.ts'

// 每个节点返回一份完整的新状态，单条路径上一次只运行一个节点。
const Schema=Annotation.Root({job:Annotation<State>()})

export function buildLoop(h:ReturnType<typeof steps>) {
  return new StateGraph(Schema)
    .addNode('generate',async({job})=>({job:await h.generate(job)}))
    .addNode('verify',({job})=>({job:h.verify(job)}))
    .addNode('search',({job})=>({job:h.search(job)}))
    .addNode('attach',({job})=>({job:h.attach(job)}))
    .addNode('handoff',({job})=>({job:h.handoff(job)}))
    .addEdge(START,'generate')
    .addEdge('generate','verify')
    .addConditionalEdges('verify',({job})=>route(job),['search','attach','handoff'])
    .addEdge('search','verify')
    .addEdge('attach',END)
    .addEdge('handoff',END)
    .compile()
}

export async function graph(input:Input,h:ReturnType<typeof steps>) {
  const result=await buildLoop(h).invoke({job:initial(input)},{recursionLimit:12})
  return result.job
}
