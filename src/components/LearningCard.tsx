import { View, Text, StyleSheet } from 'react-native';

export default function LearningCard() {
    return (
        <View style={styles.card}>
            <Text style={styles.title}>Hello STASH!</Text>
            <Text>My first React Native component.</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        padding: 20,
        backgroundColor: '#CCFF00',
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
    },
    title: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#0B0B0F',
    },
});