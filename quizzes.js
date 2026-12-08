// Hier legst du die Quizze an. Einfach Fragen ergaenzen oder neue Quizze hinzufuegen.
//
// type:  "abc"      -> Multiple Choice, Spieler klickt eine der "options"
//        "schaetzen"-> Schaetzfrage, Spieler tippt eine Zahl/Text ins Eingabefeld
//        "genau"    -> exakte Antwort, Spieler tippt ins Eingabefeld
//
// points:  Punkte, die es bei "richtig" gibt
// correct: optionale Musterloesung. Sieht NUR der Spielleiter als Hilfe.
//          (Die Punkte vergibt trotzdem immer der Spielleiter per Knopf.)

const QUIZZES = {
  test1: {
    id: "test1",
    title: "Test-Quiz 1",
    questions: [
      {
        text: "Wie viele Knochen hat ein erwachsener Mensch?",
        type: "schaetzen",
        points: 1,
        correct: "206",
      },
      {
        text: "Welches Land gewann die Fussball-WM 2014?",
        type: "abc",
        points: 1,
        options: ["Brasilien", "Deutschland", "Argentinien", "Spanien"],
        correct: "Deutschland",
      },
      {
        text: "Wie heisst die Hauptstadt von Australien?",
        type: "genau",
        points: 2,
        correct: "Canberra",
      },
      {
        text: "In welchem Jahr fiel die Berliner Mauer?",
        type: "schaetzen",
        points: 1,
        correct: "1989",
      },
    ],
  },

  test2: {
    id: "test2",
    title: "Test-Quiz 2",
    questions: [
      {
        text: "Welches Tier ist das groesste der Welt?",
        type: "abc",
        points: 1,
        options: ["Afrikanischer Elefant", "Blauwal", "Giraffe", "Pottwal"],
        correct: "Blauwal",
      },
      {
        text: "Wie viele Einwohner hat Deutschland ungefaehr (in Millionen)?",
        type: "schaetzen",
        points: 1,
        correct: "ca. 83",
      },
      {
        text: "Nenne das chemische Symbol fuer Gold.",
        type: "genau",
        points: 2,
        correct: "Au",
      },
    ],
  },
};

module.exports = { QUIZZES };
