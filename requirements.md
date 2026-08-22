Create a fitness app to track strength training over time.

### Requirements:

- use the same tech stack as the fitprof app but a different port for deployment
- use the same basic font and color scheme options as fitprof
- do not use the same data structures as fitprof, this is a unique app
- the target platform for this app is an iPhone 17 Pro in portrait, create the GUI to
 fit and be optimized for that target
- support a settings dialog similar to fitprof with font/color scheme, version number, etc
- allow the user to export and import the database
- allow the user to create/edit exercises and set the default values (most recent values)
- allow the user to create/edit routines
- allow the user to start a workout and then:
        - update the weights/reps of a exercise while doing it
        - and add exercises that were not in the routine
        - stop/save the workout saving the results and the elapsed time
        - skip an exercise
- a view that shows a graph/graphs of the weight=s and reps over time for an exercise, x axis is time



### Data structures 
(note that some of these have the same name as data structures from fitprof but they are completely independent):

- exercise: an exercise you might do at a gym, such as a lat pulldown
    - unique id
    - name string
    - optional picture (png) can be a fixed size to fit the gui
    - optional description short text
    - most recent sets
    - most recent reps/minutes
    - most recent weight
    
- routine: a group of exercises you might do at a gym, such as "leg day at O2" or "upper body at Brair Chapel gym" etc
    - unique id
    - name string
    - ordered list of exercises

- workout: created each time you go to a gym, you pick a routine, and then record which exercises you did and at what weights, initial values are populated from the exercises most recent values 
    - unique id
    - comment free text
    - date + time of the workout
    - elapsed time
    - routine id (reference to the routine selected), exercises are populated initially from the routine
    - exercises done a list of the following
        - exercise id (reference to the exercise done)
        - weight used
        - number of sets
        - number of reps/minutes per set

- settings (the app settings that persist from run to run)


