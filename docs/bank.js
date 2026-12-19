// Question IDs remain stable across revisions so saved attempts can be restored.
const sets = [
  {id:'math', name:'数学', topic:'函数与代数', icon:'math', color:'blue', rows:[
    ['若 2x + 3 = 11，则 x 的值是多少？',['3','4','5','7'],1,'等式两边同时减去 3，得到 2x = 8。再除以 2，得到 x = 4。'],
    ['函数 y = 3x − 2 的图像与 y 轴交于哪一点？',['(0, −2)','(0, 3)','(2, 0)','(3, 0)'],0,'在 y 轴上，x = 0。代入得到 y = −2，所以交点是 (0, −2)。'],
    ['一个数增加 20% 后变成 72，原数是多少？',['48','54','60','64'],2,'原数的 120% 等于 72，所以原数为 72 ÷ 1.2 = 60。'],
    ['下列哪一个式子等于 (a + b)²？',['a² + b²','a² − b²','a² + ab + b²','a² + 2ab + b²'],3,'展开 (a + b)(a + b)，中间的 ab 和 ba 合并为 2ab。'],
    ['若 f(x) = x² − 1，那么 f(−3) 等于多少？',['−10','8','−8','10'],1,'先算 (−3)² = 9，再减 1，结果为 8。']
  ]},
  {id:'english', name:'英语', topic:'词汇与语法', icon:'book', color:'orange', rows:[
    ['She ___ to school by bike every day.',['go','going','goes','gone'],2,'every day 表示经常性的动作。主语是第三人称单数 She，因此用 goes。'],
    ['We have lived here ___ 2020.',['since','for','in','during'],0,'since 后接起始时间，for 后接一段时间。2020 是起始时间。'],
    ['Which word is closest in meaning to “rapid”?',['quiet','fast','careful','steady'],1,'rapid 表示快速的，与 fast 含义最接近。steady 表示平稳的。'],
    ['If it rains tomorrow, we ___ at home.',['stayed','staying','have stayed','will stay'],3,'描述将来可能发生的事情时，if 从句用一般现在时，主句用 will 加动词原形。'],
    ['There isn’t ___ milk left in the fridge.',['many','much','a few','several'],1,'milk 在这里是不可数名词，否定句中可用 much 表示数量。']
  ]},
  {id:'physics', name:'物理', topic:'力与运动', icon:'atom', color:'violet', rows:[
    ['一辆车在 5 秒内行驶了 60 米，平均速率是多少？',['5 m/s','10 m/s','12 m/s','15 m/s'],2,'平均速率等于路程除以时间，即 60 ÷ 5 = 12 m/s。'],
    ['一个物体做匀速直线运动，它受到的合力是多少？',['0 N','1 N','等于重力','与速度成正比'],0,'速度大小和方向都不变，加速度为零。根据牛顿第二定律，合力为零。'],
    ['一个质量为 2 kg 的物体受到 6 N 的合力，加速度大小是多少？',['2 m/s²','3 m/s²','6 m/s²','12 m/s²'],1,'由 F = ma 得 a = F ÷ m = 6 ÷ 2 = 3 m/s²。'],
    ['忽略空气阻力，将小球竖直向上抛出。在最高点，它的加速度方向如何？',['竖直向上','水平向右','加速度为零','竖直向下'],3,'最高点的瞬时速度为零，但重力仍然作用在小球上，因此加速度竖直向下。'],
    ['下列哪个单位用于表示功？',['牛顿（N）','焦耳（J）','瓦特（W）','帕斯卡（Pa）'],1,'功等于力与沿力方向位移的乘积，单位为牛顿米，也就是焦耳。']
  ]},
  {id:'chinese', name:'语文', topic:'语言与表达', icon:'text', color:'pink', rows:[
    ['“春风轻轻叫醒了沉睡的田野”使用了哪种修辞手法？',['排比','拟人','反问','夸张'],1,'“叫醒”和“沉睡”赋予春风和田野人的行为与状态，属于拟人。'],
    ['下列成语中，哪个形容做事有条理、不慌乱？',['手忙脚乱','七嘴八舌','有条不紊','一筹莫展'],2,'“紊”指乱。“有条不紊”形容说话、做事层次清楚，有条理。'],
    ['下列词语中，哪个字形完全正确？',['再接再厉','迫不急待','穿流不息','一愁莫展'],0,'正确的写法分别是再接再厉、迫不及待、川流不息和一筹莫展。'],
    ['“虽然今天下雨，但是比赛照常进行。”两个分句是什么关系？',['因果','递进','条件','转折'],3,'“虽然……但是……”表示后一分句与前一分句引出的预期不同，属于转折关系。'],
    ['“窗外的雨渐渐停了。”这句话的主语中心语是什么？',['窗外','雨','渐渐','停'],1,'“窗外的”修饰“雨”，“渐渐”修饰“停”。句子陈述的对象是“雨”。']
  ]}
];
const bank = Object.fromEntries(sets.flatMap(s=>s.rows.map(([prompt,choices,answer,why],i)=>
  [s.id+i,{id:s.id+i,subject:s.id,prompt,choices,answer,why}])));
if (typeof module !== 'undefined') module.exports={sets,bank};
