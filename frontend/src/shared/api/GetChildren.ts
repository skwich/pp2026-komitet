// TODO
// Здесь должен быть код запроса к бэку, который вернет список детей
// Для экрана "Мои дети" и для проверки на экране "Выбор раздела"

export interface Child {
  //Заполнить
}

export async function getMyChildren(){
    // Поменять заглушку
    var hasChildren = Math.floor(Math.random() * 10) % 2 === 0;

    if (hasChildren) {
        return [
            { id: 1, name: "Бибоп" },
        ];
    }

    return [];
}