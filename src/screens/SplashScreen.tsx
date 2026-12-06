import React, {useEffect} from "react";
import {
 View,
 Image,
 StyleSheet
} from "react-native";


export default function SplashScreen({navigation}:any){

useEffect(()=>{

 const timer=setTimeout(()=>{

   navigation.replace("Subjects");

 },3000);


 return ()=>clearTimeout(timer);

},[]);


return(

<View style={styles.container}>

<Image
 source={require("../../assets/full-splash.png")}
 style={styles.image}
/>

</View>

)

}


const styles=StyleSheet.create({

container:{
 flex:1,
 backgroundColor:"#FFFDF7"
},

image:{
 width:"100%",
 height:"100%",
 resizeMode:"contain"
}

});