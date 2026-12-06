import mongoose from 'mongoose'

const accSchema = new mongoose.Schema({
    user:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:[true , "Account must be belong to the user "],
        index:true
    },

    status:{
        type: String,
        enum:{
            values:["ACTIVE", "FROZEN" , "CLOSED"],
            message:"Status can be either ACTIVE, FROZEN , CLOSED "
        },
         default:"ACTIVE",
    },

    currency:{
        type:String,
        required:[true , "Currency is required to create an account"],
        default:"PKR"
    },

}, {
    timestamps:true
})


accSchema.index({user:1 , status:1})


export const useraccountmodel = mongoose.model("user-account" , accSchema)