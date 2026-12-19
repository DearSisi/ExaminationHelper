// Test double only. Never shipped in docs/.
module.exports={async generate({role,allowed}){
  if(role==='study')return {concept:'explanation',example:'',solution:'',variant:'',variantAnswer:'',question:'practice',answer:'solution'};
  if(['chapter','final'].includes(role))
    return {questions:allowed.slice(0,5).map(source=>({question:role,answer:'solution',source}))};
  return {text:'summary',citations:allowed};
}};
