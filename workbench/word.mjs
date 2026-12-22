import { Document, Packer, Paragraph, TextRun, HeadingLevel, Footer } from 'docx'
import JSZip from 'jszip'
import { DOMParser } from '@xmldom/xmldom'
import { openEdition } from '../src/editions.ts'

const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const font={ascii:'Calibri',hAnsi:'Calibri',eastAsia:'Microsoft YaHei'}
const refTitle='引文清单'

export async function readParagraphs(bytes) {
  // 只读本机渲染器刚创建的 DOCX。
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true})
  const xml=await zip.file('word/document.xml').async('string')
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  return Array.from(doc.getElementsByTagNameNS(ns,'p'),p=>
    Array.from(p.getElementsByTagNameNS(ns,'t'),t=>t.textContent).join(''))
}

export async function exportWord(db,token,task,version) {
  const {view,digest}=openEdition(db,token,task,version,true)
  const {title,byline,blocks,references}=view
  const heading=text=>new Paragraph({
    heading:HeadingLevel.HEADING_1,keepNext:true,spacing:{before:224,after:84},
    children:[new TextRun({text,font,bold:true,color:'4837AD',size:28})]
  })
  const line=(text,small=false)=>new Paragraph({
    spacing:{after:84,line:362},keepLines:true,
    children:[new TextRun({text,font,color:small?'475372':'182545',size:small?21:24})]
  })
  const key='内容摘要 '+digest.slice(0,16)
  const children=[
    new Paragraph({heading:HeadingLevel.TITLE,spacing:{after:100},
      children:[new TextRun({text:title,font,bold:true,size:38,color:'152449'})]}),
    line(byline,true),
    ...blocks.flatMap(b=>[heading(b.title),...b.lines.map(text=>line(text))]),
    heading(refTitle),...references.map(r=>line(r,true)),line(key,true)
  ]
  const footer=new Footer({children:[new Paragraph({
    children:[new TextRun({font,size:18,color:'475372',text:title+'     |     '+digest.slice(0,16)})]
  })]})
  const doc=new Document({creator:'PAY',title,sections:[{
    properties:{page:{size:{width:11906,height:16838},margin:{top:1100,bottom:1100,left:1230,right:1230}}},
    footers:{default:footer},children
  }]})
  const bytes=await Packer.toBuffer(doc)
  const actual=await readParagraphs(bytes)
  const expected=[title,byline,...blocks.flatMap(b=>[b.title,...b.lines]),refTitle,...references,key]
  if(JSON.stringify(actual)!==JSON.stringify(expected)) throw Error('文件内容与冻结稿不一致')
  // 等待打包和读回期间，权限可能改变。发送前再检查一次。
  if(openEdition(db,token,task,version,true).digest!==digest) throw Error('版本发生变化')
  return bytes
}
