import 'dotenv/config'
import app from './src/index.js'
import morgan from 'morgan';
import connectToDb from './src/db-config/db.js';


connectToDb()
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});