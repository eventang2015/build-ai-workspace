// 只影响独立实验进程，在加载框架前关闭自动追踪。
process.env.LANGSMITH_TRACING = 'false'
process.env.LANGCHAIN_TRACING_V2 = 'false'
process.env.LANGCHAIN_TRACING = 'false'
