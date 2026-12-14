'use strict';
window.HUWMM_CONTRACT=Object.freeze({
  tasks:[
    {id:'re',name:'Motion reconstruction',intro:'Recover the body and wearable camera trajectory from the observed frames.',interval:'Observed interval',
      past:['Observed','Model history','Model history'],right:['Observed','Generated target','Generated target'],
      pastFlow:['given','history','history'],targetFlow:['given','generated','generated'],
      paths:[[0,1],[0,2],[1,2]],
      output:[{key:'recon-physical',name:'Reconstructed motion',labels:['Human motion · GT / Pred','Wearable camera · GT / Pred']}],
      note:'Gray shows reference motion. Blue shows reconstructed motion.'},
    {id:'fc',name:'Motion forecasting',intro:'Predict future body and camera motion using only the past.',interval:'Unobserved future',
      past:['Observed','Model history','Model history'],right:['Not read','Generated target','Generated target'],
      pastFlow:['given','history','history'],targetFlow:['absent','generated','generated'],
      paths:[[0,1],[0,2],[2,1]],
      output:[{key:'forecast-physical',name:'Forecast motion',labels:['Human motion · GT / Pred','Wearable camera · GT / Pred']}],
      note:'Gray shows reference motion. Blue shows the forecast.'},
    {id:'jo',name:'Joint video–motion generation',intro:'Generate future video, human motion and camera dynamics together.',interval:'Unobserved future',
      past:['Observed','Observed','Observed'],right:['Generated target','Generated target','Generated target'],
      pastFlow:['given','given','given'],targetFlow:['generated','generated','generated'],
      paths:[[0,1],[1,0],[1,2],[2,1],[2,0]],
      output:[{key:'joint-rgb',name:'Generated video'},{key:'joint-physical',name:'Body and camera',labels:['Human motion','Camera dynamics'],follow:true}],
      note:'Video, body and camera share one generated interval.'},
    {id:'co',name:'Motion-conditioned video generation',intro:'Generate video along a given body and camera trajectory.',interval:'Future with controls',
      past:['Observed','Observed','Observed'],right:['Generated target','Given motion','Given pose'],
      pastFlow:['given','given','given'],targetFlow:['generated','given','given'],
      paths:[[1,0],[2,0]],
      output:[{key:'conditioned-rgb',name:'Generated video'}],
      note:'The same interval with physical controls supplied.'},
  ],
  atlas:[
    {id:'ee4d',label:'Ego-Exo4D',kind:'Synchronized ego & exo capture',headline:'1,286.30 video hours in v2',extra:['5,035 takes','221.26 egocentric hours'],desc:'Synchronized wearable and observer views of skilled human activities.',official:'https://docs.ego-exo4d-data.org/changelog/',image:'atlas-ee4d',credit:'Basketball · Ego-Exo4D'},
    {id:'nymeria',label:'Nymeria / NymeriaPlus',kind:'Egocentric & exocentric',headline:'300+ h in original release',extra:['1,200 sequences','264 participants'],desc:'Wearable and external cameras capture everyday activities with full-body motion in a shared world frame.',official:'https://github.com/facebookresearch/nymeria_dataset',image:'atlas-nymeria',credit:'Project Aria / Meta Reality Labs Research · CC BY-NC 4.0'},
    {id:'robo',label:'RoboMoCap',kind:'Egocentric & exocentric',headline:'200+ recording hours',extra:['14 participants','8 activity families'],desc:'Whole-body capture with egocentric cameras, locomotion and manipulation.',official:'https://bitrobot-foundation.github.io/robomocap/',image:'atlas-robo',credit:'Handling boxes · RoboMoCap'},
    {id:'ace',label:'ACE',kind:'Egocentric',headline:'150 h capture (project-reported)',extra:['200 task categories','75,000 interaction episodes'],desc:'Wearable and room-scale capture of everyday interactions.',official:'https://ace-data-engine.github.io/ACE-Data-0/',image:'atlas-ace',credit:'Preparing tea · ACE'},
    {id:'embody',label:'Embody3D',kind:'Exocentric',headline:'500 h 3D motion',extra:['439 participants','54M+ tracked frames'],desc:'Multiview studio capture for articulated full-body tracking.',official:'https://github.com/facebookresearch/embody-3d',image:'atlas-embody',credit:'Codec Avatars Lab, Meta · CC BY-NC 4.0'},
    {id:'bedlam',label:'BEDLAM2.0',kind:'Exocentric · Synthetic human sequences',headline:'8M+ synthetic images',extra:['27,480 video sequences'],desc:'Rendered humans with known body motion and moving cameras.',official:'https://bedlam2.is.tue.mpg.de/',image:null,credit:'BEDLAM2.0 · synthetic sequence count'},
  ],
  views:[
  {
    "name": "Egocentric",
    "cases": [
      {
        "id": "tea",
        "name": "Preparing tea",
        "source": "ACE"
      },
      {
        "id": "basketball",
        "name": "Basketball",
        "source": "Ego-Exo4D"
      }
    ]
  },
  {
    "name": "Exocentric",
    "cases": [
      {
        "id": "boxes",
        "name": "Handling boxes",
        "source": "RoboMoCap"
      },
      {
        "id": "baking",
        "name": "Baking brownies",
        "source": "Ego-Exo4D"
      }
    ]
  }
],
  resultTimesByCase:{"tea": [0.0, 0.7, 1.5, 3.0, 4.1, 5.6], "basketball": [0.0, 0.3, 0.5, 0.7, 1.0, 1.3], "boxes": [0.0, 0.8, 1.4, 2.1, 3.8, 5.0], "baking": [0.0, 0.9, 1.7, 2.7, 3.6, 4.5]}
});
