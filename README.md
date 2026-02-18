To run the emulator locally from the project root:
> npm run dev

To test the PUT method for ml, run this in terminal:
> curl -X PUT http://127.0.0.1:5001/ik13H "Content-Type: application/json"   -d '{H
        "mean": 21.37,
        "variance": 0.82,
        "threshold": 9.5,
        "modelVersion": 1,
        "timestamp": 1739889000000>  }'
