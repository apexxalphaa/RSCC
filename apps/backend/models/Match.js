import mongoose from "mongoose";

const matchSchema = new mongoose.Schema(
{
    matchNumber:{
        type:String,
        unique:true,
    },

    setupProgress:{
        type:Number,
        default:0,
    },

    scoringMode:{
        type:String,
        enum:["offline","online"],
        default:"offline",
    },

    matchType:{
        type:String,
        enum:[
            "Friendly",
            "Practice",
            "Tournament",
            "League",
            "Knockout"
        ],
        default:"Friendly",
    },

    status:{
        type:String,
        enum:[
            "Draft",
            "Ready",
            "Live",
            "Completed",
            "Processing",
            "Synced",
            "Abandoned"
        ],
        default:"Draft",
    },

    details:{
        venue:{
            type:String,
            default:"",
        },

        ground:{
            type:String,
            default:"",
        },

        city:{
            type:String,
            default:"",
        },

        overs:{
            type:Number,
            default:20,
        },

        matchDate:{
            type:Date,
            default:Date.now,
        }
    },

    teams:{
        home:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Team",
        },

        away:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Team",
        }
    },

    playingXI:{
        home:[
            {
                type:mongoose.Schema.Types.ObjectId,
                ref:"Player",
            }
        ],

        away:[
            {
                type:mongoose.Schema.Types.ObjectId,
                ref:"Player",
            }
        ]
    },

    captains:{
        home:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Player",
        },

        away:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Player",
        }
    },

    wicketKeepers:{
        home:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Player",
        },

        away:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Player",
        }
    },

    toss:{
        winner:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Team",
        },

        decision:{
            type:String,
            enum:[
                "",
                "bat",
                "bowl"
            ],
            default:"",
        }
    },

    openingPlayers:{

        striker:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Player",
        },

        nonStriker:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Player",
        },

        bowler:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Player",
        }

    },

    currentInnings:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"Innings",
    },

    winner:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"Team",
    },

    createdBy:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
    },

    // Tournament linkage (optional: standalone matches leave these unset)
    tournament:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"Tournament",
    },

    stage:{
        type:String,
        enum:["league","quarterfinal","semifinal","final"],
    },

    round:Number,

    bracketPosition:Number,

    // Final outcome. The tournament points table is derived from this only.
    result:{
        kind:{
            type:String,
            enum:["win","tie","no_result"],
        },
        winner:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"Team",
        },
        home:{ runs:Number, wickets:Number, balls:Number, allOut:Boolean },
        away:{ runs:Number, wickets:Number, balls:Number, allOut:Boolean },
        tieBreak:String,
        note:String,
        recordedBy:{
            type:mongoose.Schema.Types.ObjectId,
            ref:"User",
        },
        recordedAt:Date,
    }

},
{
    timestamps:true,
});

matchSchema.index({ tournament:1, stage:1, round:1 });

export default mongoose.model(
    "Match",
    matchSchema
);
