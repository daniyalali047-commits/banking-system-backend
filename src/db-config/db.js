import mongoose from 'mongoose'

export default function connectToDb(){
    mongoose.connect(process.env.MONGO_URI).then(()=>{
        console.log("DataBase is Connected");
        
    }).catch(error=>{
        console.log("Cannot connect to db" ,error.message)
        process.exit(1)
    })
}