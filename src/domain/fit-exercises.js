// FIT exercise_category and category-specific exercise_name values from Garmin's
// FIT profile: https://github.com/garmin/fit-javascript-sdk/blob/main/src/profile.js
// An omitted subtype means the general category, never a guessed specific exercise.
const categories = {
  benchPress:0, calfRaise:1, carry:3, core:5, crunch:6, curl:7,
  deadlift:8, flye:9, hipRaise:10, hipStability:11, lateralRaise:14,
  legCurl:15, legRaise:16, lunge:17, plank:19, pullUp:21, pushUp:22,
  row:23, shoulderPress:24, sitUp:27, squat:28, totalBody:29, tricepsExtension:30
};

const mappings = [
  ['Barbell Back Squat','squat',6], ['Front Squat','squat',8],
  ['Conventional Deadlift','deadlift',0], ['Romanian Deadlift','deadlift',23],
  ['Leg Press','squat',0], ['Leg Extension','squat'], ['Lying Leg Curl','legCurl',0],
  ['Walking Lunge','lunge',78], ['Bulgarian Split Squat','lunge'], ['Hip Thrust','hipRaise'],
  ['Standing Calf Raise','calfRaise',18], ['Barbell Bench Press','benchPress',1],
  ['Incline Dumbbell Press','benchPress',9], ['Dumbbell Fly','flye',2],
  ['Push-Up','pushUp',77], ['Cable Crossover','flye',0], ['Pull-Up','pullUp',38],
  ['Assisted Pull-Up','pullUp'], ['Barbell Bent-Over Row','row',46],
  ['Single-Arm Dumbbell Row','row',2], ['Chest-Supported Row','row'],
  ['Barbell Overhead Press','shoulderPress',14], ['Dumbbell Lateral Raise','lateralRaise',34],
  ['Cable Face Pull','row',5], ['Triceps Pushdown','tricepsExtension'],
  ['Overhead Triceps Extension','tricepsExtension'], ['Hammer Curl','curl',16],
  ['EZ-Bar Curl','curl',38], ['Plank','plank',43], ['Side Plank','plank',66],
  ['Hanging Knee Raise','legRaise',0], ['Cable Crunch','crunch'], ['Sit-Up','sitUp',37],
  ['Windshield Wipers','core'], ['Bird Dog','core'], ['Side-Lying Leg Lift','hipStability'],
  ['Goblet Squat','squat',37], ['Dumbbell Floor Chest Press','benchPress',7],
  ['Resistance Band Row','row'], ['Reverse Lunge Biceps Curl','totalBody'],
  ['Dead Bug with Dumbbell','core'], ['Dumbbell Romanian Deadlift','deadlift'],
  ['Dumbbell Shoulder Press','shoulderPress',15], ['Standing Band Glute Kickback','hipRaise'],
  ['Dumbbell Suitcase March','carry'], ['Plank Shoulder Taps','plank',94],
  ['Band Pull-Apart','lateralRaise'], ['Dumbbell Curl','curl',37], ['Pec Fly','flye'],
  ['Rear Delt Fly','flye'], ['Rear Delt / Pec Fly','flye'],
  ['Converging Shoulder Press','shoulderPress'], ['Diverging Lat Pulldown','pullUp',13],
  ['Converging Chest Press','benchPress'], ['Seated Row','row'],
  ['Seated Dip','tricepsExtension'], ['Precor Triceps Extension','tricepsExtension']
];

function key(name) {
  return String(name ?? '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g,'');
}
const byName = new Map(mappings.map(([name,category,subtype]) =>
  [key(name), { category:categories[category], subtype, broad:subtype == null }]));

export function mapFitExercise(name) {
  // Unrecognized names stay unknown rather than silently becoming another exercise.
  return byName.get(key(name)) ?? { category:65534, subtype:undefined, broad:true };
}
