# API NekoAir (ASP.NET Core, .NET 10) per Railway o qualunque servizio a container.
# Contesto di build: la cartella apps/api.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY src/Oasi.Api/Oasi.Api.csproj src/Oasi.Api/
RUN dotnet restore src/Oasi.Api/Oasi.Api.csproj
COPY src/ src/
RUN dotnet publish src/Oasi.Api/Oasi.Api.csproj -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
ENV ASPNETCORE_ENVIRONMENT=Production DOTNET_RUNNING_IN_CONTAINER=true
# Railway indica la porta in PORT; altrove si usa la 8080
USER $APP_UID
CMD ["sh", "-c", "ASPNETCORE_HTTP_PORTS=${PORT:-8080} exec dotnet Oasi.Api.dll"]
