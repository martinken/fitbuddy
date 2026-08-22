const threeSets = () => [0,1,2].map((position) => ({ position, weightKg:null, reps:10, durationSeconds:null }));

export const BUNDLED_EXERCISES = Object.freeze([
  {
    key:'img-6245-dumbbell-curl-v1', imageKey:'dumbbell-curl', name:'Dumbbell Curl',
    description:'Free-weight biceps curl. Stand or sit tall with a matching dumbbell in each hand, keep your elbows close to your sides, and curl the weights without swinging. Lower them under control.',
    trackingMode:'reps', defaultSets:threeSets()
  },
  {
    key:'img-6246-rear-delt-pec-fly-v1', imageKey:'rear-delt-pec-fly', name:'Rear Delt / Pec Fly',
    description:'Selectorized dual-purpose machine. Adjust the seat so the handles align with your shoulders. For rear delts, face the pad and sweep your arms back. For pec fly, sit against the pad and bring the handles together. Keep your chest supported and move with control.',
    trackingMode:'reps', defaultSets:threeSets()
  },
  {
    key:'img-6248-converging-shoulder-press-v1', imageKey:'converging-shoulder-press', name:'Converging Shoulder Press',
    description:'Adjust the seat so the handles begin near shoulder height. Keep your back against the pad and press the handles upward and slightly inward. Lower with control without shrugging your shoulders.',
    trackingMode:'reps', defaultSets:threeSets()
  },
  {
    key:'img-6251-diverging-lat-pulldown-v1', imageKey:'diverging-lat-pulldown', name:'Diverging Lat Pulldown',
    description:'Secure the thigh pad and sit tall. Grasp the independent handles overhead, pull your elbows down toward your sides as the handles diverge, and squeeze your back. Return slowly without lifting from the seat.',
    trackingMode:'reps', defaultSets:threeSets()
  },
  {
    key:'img-6254-converging-chest-press-v1', imageKey:'converging-chest-press', name:'Converging Chest Press',
    description:'Adjust the seat so the handles align with mid-chest. Keep your back against the pad, press forward as the handles converge, and stop short of locking your elbows. Return under control.',
    trackingMode:'reps', defaultSets:threeSets()
  },
  {
    key:'img-6256-seated-row-v1', imageKey:'seated-row', name:'Seated Row',
    description:'Adjust the seat or chest pad for a supported, neutral posture. Reach for the handles, pull your elbows back toward your ribs, and squeeze your shoulder blades. Return slowly without rounding your back.',
    trackingMode:'reps', defaultSets:threeSets()
  },
  {
    key:'img-6258-seated-dip-v1', imageKey:'seated-dip', name:'Seated Dip',
    description:'Adjust the seat and handles so you can begin with bent elbows and relaxed shoulders. Keep your torso against the pad and press the handles down using your triceps. Return with control without shrugging.',
    trackingMode:'reps', defaultSets:threeSets()
  }
]);
